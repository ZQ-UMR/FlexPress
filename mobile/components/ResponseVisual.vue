<template>
 <view id="fp-visual-host" :payload="payload" :change:payload="visual.update" class="visual-root">
  <view class="surface-panel">
   <view class="panel-heading"><text>三维动态响应</text><text class="mini-badge">单点测量示意</text></view>
   <view class="fp-surface"></view>
   <view v-if="!payload.valid" class="surface-empty">等待有效数据</view>
   <view class="surface-footer"><text>低响应</text><view class="color-scale"></view><text>高响应</text></view>
   <text class="surface-note">{{ payload.source==='demo'?'演示数据 · ':'' }}峰高随响应变化，位置与形状固定，非空间压力分布</text>
  </view>
  <view class="chart-panel">
   <view class="panel-heading"><text>{{ ({pressure:'压力',response:'按压响应',resistance:'电阻',voltage:'电压',position:'位置'})[payload.metric] }}随时间变化</text><text class="chart-tag">{{payload.windowSeconds}} 秒窗口</text></view>
   <view class="fp-chart"></view>
   <text class="chart-note">以手机接收时间绘制；缺帧和异常处断开，不补造数据。</text>
  </view>
 </view>
</template>
<script>
export default { props:{payload:{type:Object,default:()=>({})}} };
</script>
<script module="visual" lang="renderjs">
import {mountVisual} from '../common/visual.js';
let graph;
export default {
 mounted(){this.$nextTick(()=>{graph=mountVisual(document.getElementById('fp-visual-host'));if(this.pending)graph.setData(this.pending);});},
 beforeUnmount(){graph?.dispose();graph=null;},
 beforeDestroy(){graph?.dispose();graph=null;},
 methods:{update(value){this.pending=value;if(graph)graph.setData(value);}}
};
</script>
<style scoped>
.visual-root{width:100%}.surface-panel,.chart-panel{position:relative;border:1px solid #203a47;border-radius:22px;background:linear-gradient(145deg,#112a37,#0b1d28);overflow:hidden}.panel-heading{display:flex;justify-content:space-between;align-items:center;padding:21px 22px 0;font-size:16px;font-weight:600;letter-spacing:.4px}.mini-badge{font-size:10px;color:#9bb7c5;font-weight:400;padding:5px 9px;border:1px solid #365260;border-radius:20px}.fp-surface{height:340px;width:100%;position:relative}.surface-empty{position:absolute;top:48%;left:0;width:100%;text-align:center;color:#7897a7;pointer-events:none;font-size:13px}.surface-footer{display:flex;align-items:center;justify-content:center;gap:12px;font-size:10px;color:#9bb5c3;margin:0 0 12px}.color-scale{width:150px;height:5px;background:linear-gradient(90deg,#155ddd,#00a9ef,#00dec9,#a6ee55,#f4f17b);border-radius:10px}.surface-note{display:block;text-align:center;color:#7191a2;font-size:11px;padding:0 14px 20px;line-height:1.6}.chart-panel{margin-top:16px;background:#0e212c}.chart-tag{font-size:10px;color:#7899a9;font-weight:400}.fp-chart{height:175px;margin:16px 18px 0}.chart-note{display:block;padding:9px 22px 18px;color:#6d8c9d;font-size:10px;line-height:1.5}@media(max-width:600px){.fp-surface{height:260px}.panel-heading{padding:18px 17px 0;font-size:15px}.fp-chart{height:160px;margin:13px 10px 0}.surface-note{font-size:10px;padding-bottom:16px}.chart-note{padding:8px 17px 15px}}
</style>
