// ASCII协议 R,序号,电阻欧姆\n。不要把文本按float32二进制解析。
export const SERVICE_UUID='7b8e0001-2a11-4f89-a121-001122334455';
export const DATA_UUID='7b8e0002-2a11-4f89-a121-001122334455';
export const normalizeUUID=v=>String(v||'').toLowerCase();
export class FrameParser {
 constructor(){this.reset();}
 reset(){this.line='';this.overflow=false;this.previous=null;}
 push(buffer){
  const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer),events=[];
  for(const byte of bytes){
   if(byte===10){if(!this.overflow){const e=this.parse(this.line.replace(/\r$/,''));if(e)events.push(e);}this.line='';this.overflow=false;}
   else if(!this.overflow){this.line+=String.fromCharCode(byte);if(this.line.length>128){this.line='';this.overflow=true;events.push({type:'error',code:'PROTOCOL',message:'数据帧过长，已丢弃'});}}
  }
  return events;
 }
 parse(line){
  if(!line||line==='WAIT')return null;
  if(/^ERR,(I2C|RANGE|SUPPLY)$/.test(line))return {type:'error',code:line.slice(4),message:({I2C:'ADS1115通信异常',RANGE:'分压或电阻超出当前范围',SUPPLY:'A1供电异常，请检查3V3接线'})[line.slice(4)]};
  const j=/^J,(\d{1,5}),(-?\d{1,4}),(\d{1,4})$/.exec(line);
  const m=j||/^R,(\d{1,5}),(\d+(?:\.\d+)?)$/.exec(line);
  if(!m)return {type:'error',code:'PROTOCOL',message:'收到无法识别的数据格式'};
  const seq=Number(m[1]),resistance=j?null:Number(m[2]);
  if(seq>65535||(!j&&(!Number.isFinite(resistance)||resistance<0||resistance>10000000))||(j&&(Number(j[2])< -20||Number(j[2])>3620||Number(j[3])>1000)))return {type:'error',code:'PROTOCOL',message:'序号或测量值无效'};
  const delta=this.previous===null?1:(seq-this.previous+65536)%65536;
  if(delta===0)return {type:'duplicate',seq};
  if(delta>32768)return {type:'error',code:'ORDER',message:'序号倒退，建议重新连接设备'};
  this.previous=seq;return j?{type:'sample',kind:'joystick',seq,voltage:Number(j[2])/1000,position:Number(j[3])/10,missing:delta-1}:{type:'sample',seq,resistance,missing:delta-1};
 }
}
