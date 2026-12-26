import {FrameParser,SERVICE_UUID,DATA_UUID,normalizeUUID} from './protocol.mjs';
export function bleSupported(){return typeof plus!=='undefined' && plus.os?.name==='Android';}
export async function androidPermissions(){
 if(!bleSupported())throw Error('请在安卓App中连接蓝牙；电脑预览可使用演示模式');
 const sdk=Number(plus.android.importClass('android.os.Build$VERSION').SDK_INT);
 const permissions=sdk>=31?['android.permission.BLUETOOTH_SCAN','android.permission.BLUETOOTH_CONNECT']:['android.permission.ACCESS_FINE_LOCATION'];
 await new Promise((resolve,reject)=>plus.android.requestPermissions(permissions,result=>{
  const denied=[...(result.deniedAlways||[]),...(result.deniedPresent||[])];
  if(denied.length)reject(Error(sdk>=31?'请在应用设置中允许“附近设备”权限':'请允许蓝牙扫描所需的定位权限，并打开系统定位开关'));
  else resolve();
 },e=>reject(Error(e.message||'权限申请失败'))));
}
export function describeBLEError(error){
 const texts={10000:'蓝牙尚未初始化',10001:'请打开手机蓝牙',10002:'未找到设备，请重新搜索',10003:'连接失败，请确认ESP32供电且未被电脑占用',10004:'设备服务不匹配，请确认是FlexPress采集固件',10005:'没有找到测量数据特征',10006:'连接已断开',10007:'数据特征不支持通知',10008:'手机蓝牙系统异常，请重试',10009:'手机不支持BLE',10012:'蓝牙操作超时，请重试'};
 return texts[error?.errCode]||error?.message||error?.errMsg||'蓝牙操作失败';
}
export class BLEClient {
 constructor(onEvent,{api,permission=androidPermissions,supported=bleSupported,scanMs=12000}={}){
  this.api=api||(typeof uni!=='undefined'?uni:null);this.permission=permission;this.supported=supported;this.emit=onEvent;this.scanMs=scanMs;
  this.parser=new FrameParser();this.devices=new Map();this.link='';this.subscribed=false;this.disposed=false;this.generation=0;this.lastDevice=null;
  this.found=r=>{for(const d of r.devices||[]){const name=d.localName||d.name||'';if(['FP_01','FP_JOY_01'].includes(name)||(d.advertisServiceUUIDs||[]).some(s=>normalizeUUID(s)===SERVICE_UUID))this.devices.set(d.deviceId,{...d,name:name||'FP_01'});}this.emit({type:'devices',devices:[...this.devices.values()]});};
  this.changed=r=>{if(!r.connected && r.deviceId===this.link){this.generation++;this.link='';this.subscribed=false;this.parser.reset();this.state('disconnected','蓝牙已断开，可重新连接');}};
  this.value=r=>{
   if(!this.subscribed||r.deviceId!==this.link||normalizeUUID(r.serviceId)!==SERVICE_UUID||normalizeUUID(r.characteristicId)!==DATA_UUID)return;
   for(const event of this.parser.push(r.value))this.emit(event);
  };
 }
 state(phase,message){this.phase=phase;this.emit({type:'state',phase,message});}
 call(name,params={},timeout=10000){
  return new Promise((resolve,reject)=>{
   if(typeof this.api?.[name]!=='function')return reject(Error('当前环境不支持'+name));
   const timer=setTimeout(()=>reject(Error('蓝牙操作超时，请重试')),timeout);
   try{this.api[name]({...params,success:r=>{clearTimeout(timer);resolve(r);},fail:e=>{clearTimeout(timer);reject(e);}});}catch(e){clearTimeout(timer);reject(e);}
  });
 }
 register(){
  if(this.registered)return;this.registered=true;
  this.api.onBluetoothDeviceFound(this.found);this.api.onBLEConnectionStateChange(this.changed);this.api.onBLECharacteristicValueChange(this.value);
 }
 async scan(){
  if(this.disposed)throw Error('页面已关闭');
  if(!this.supported())throw Error('电脑浏览器仅支持界面演示；请用安卓App连接ESP32');
  await this.permission();await this.disconnect(false);this.register();await this.call('openBluetoothAdapter');
  this.devices.clear();this.emit({type:'devices',devices:[]});this.state('scanning','正在搜索ESP32采集设备…');
  try{await this.call('startBluetoothDevicesDiscovery',{allowDuplicatesKey:true});}
  catch(e){this.state('error',describeBLEError(e));throw e;}
  this.scanTimer=setTimeout(()=>{this.stopScan().then(()=>this.state('idle',this.devices.size?'请选择设备连接':'未发现FP_01或FP_JOY_01，请检查供电并关闭电脑蓝牙接收程序'));},this.scanMs);
 }
 async stopScan(){clearTimeout(this.scanTimer);this.scanTimer=null;if(!this.registered)return;try{await this.call('stopBluetoothDevicesDiscovery',{},2000);}catch{} }
 async connect(device){
  if(!this.supported())throw Error('请在安卓App中连接设备');
  await this.stopScan();await this.disconnect(false);this.register();this.lastDevice=device;
  const ticket=++this.generation;this.link=device.deviceId;this.parser.reset();this.state('connecting','正在连接并订阅数据…');
  const guard=()=>{if(ticket!==this.generation||this.disposed)throw Error('连接已取消');};
  try{
   await this.call('createBLEConnection',{deviceId:this.link,timeout:10000});guard();
   const services=await this.call('getBLEDeviceServices',{deviceId:this.link});guard();
   const service=services.services.find(s=>normalizeUUID(s.uuid)===SERVICE_UUID);
   if(!service)throw Error('设备服务不匹配，请确认已烧录FlexPress采集程序');
   const chars=await this.call('getBLEDeviceCharacteristics',{deviceId:this.link,serviceId:service.uuid});guard();
   const characteristic=chars.characteristics.find(c=>normalizeUUID(c.uuid)===DATA_UUID && (c.properties.notify||c.properties.indicate));
   if(!characteristic)throw Error('没有可订阅的测量数据特征');
   // 监听已注册，再订阅，避免漏掉首个通知。设备无需写入启动命令。
   this.subscribed=true;
   await this.call('notifyBLECharacteristicValueChange',{deviceId:this.link,serviceId:service.uuid,characteristicId:characteristic.uuid,state:true});guard();
   this.state('connected','已连接设备，等待数据');
  }catch(e){
   const id=device.deviceId;
   if(ticket===this.generation){this.link='';this.subscribed=false;this.state('error',describeBLEError(e));}
   try{await this.call('closeBLEConnection',{deviceId:id},2000);}catch{}
   throw e;
  }
 }
 async disconnect(show=true){
  clearTimeout(this.scanTimer);this.scanTimer=null;this.generation++;const id=this.link;this.link='';this.subscribed=false;this.parser.reset();
  if(id){try{await this.call('closeBLEConnection',{deviceId:id},2000);}catch{}}
  if(show)this.state('disconnected','设备已断开');
 }
 async dispose(){
  this.disposed=true;await this.stopScan();await this.disconnect(false);
  if(this.registered){this.api.offBluetoothDeviceFound?.(this.found);this.api.offBLEConnectionStateChange?.(this.changed);this.api.offBLECharacteristicValueChange?.(this.value);}
  try{if(this.registered)await this.call('closeBluetoothAdapter',{},2000);}catch{}
 }
}
