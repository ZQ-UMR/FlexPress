import test from 'node:test';
import assert from 'node:assert/strict';
import {saveTextFile} from '../common/export.mjs';

test('Android原生环境不执行浏览器分支，系统文档保存写入UTF-8并关闭流',async()=>{
 const writes=[];let closed=false;
 class Intent{addCategory(){}setType(type){this.type=type;}putExtra(key,value){this.title=value;}}
 const stream={write:b=>writes.push(Buffer.from(b)),flush(){},close(){closed=true;}};
 const resolver={openOutputStream:()=>stream};const data={getData:()=>({uri:'test://document'})};
 const activity={getContentResolver:()=>resolver,startActivityForResult(intent,code){assert.equal(intent.title,'test.csv');queueMicrotask(()=>this.onActivityResult(code,-1,data));}};
 globalThis.plus={os:{name:'Android'},android:{runtimeMainActivity:()=>activity,importClass:()=>Intent,newObject:(name,value)=>({getBytes:()=>Buffer.from(value,'utf8')}),invoke:(obj,method,...args)=>obj[method](...args)}};
 try{assert.equal(await saveTextFile('test.csv','电压,位置\n1.65,50'),'test.csv');assert.equal(Buffer.concat(writes).toString('utf8'),'电压,位置\n1.65,50');assert.equal(closed,true);assert.equal(activity.onActivityResult,undefined);}finally{delete globalThis.plus;}
});
test('不支持文档或Android的平台明确报错，不宣称保存成功',async()=>{
 await assert.rejects(saveTextFile('test.csv','data'),/当前环境不支持文件保存/);
});
