# FlexPress Android · 1.3.0

uni-app / Vue 3 / Three.js。想先看效果可运行 H5 演示，真实 BLE 通信请在安卓真机上测试。

## 本地运行

1. 安装 Node.js 24，在此目录执行 `npm ci --ignore-scripts` 和 `npm test`。
2. 用 HBuilderX 导入 **mobile 目录**，安装 uni-app Vue 3 编译插件。本次资源构建使用编译器 5.34。
3. 在 manifest.json 中获取自己的 DCloud AppID，为发行版设置自己的 Android 包名，替换 org.example.flexpress。开发时连接手机，允许 USB 调试，在 HBuilderX 选择运行到 Android 设备。
4. 独立安装时用 HBuilderX 的原生 App 打包功能，选择 Android APK、自己的包名与签名。保管好证书和密码，避免将签名文件或个人配置提交到仓库。

## 实测

给已烧录[电阻固件](../docs/integration.md)的板子供电。开启手机蓝牙，允许附近设备权限，旧版 Android 按提示开启定位。在应用内搜索 FP_01，连接后等曲线稳定，在无外力时设定基线 R₀。开始记录，依次轻按、保持、松开，重复几次，再停止并导出 CSV 或 JSON。每次最多记录 12000 点，20 Hz 下约 10 分钟。

- 电阻帧的单位为 Ω。按压响应幅度取 |R − R₀| / R₀，CSV 的 relative_change 保留正负号。三维峰面与时间曲线共用单点数据。
- 有独立标定数据时，在标定区输入 2–50 组电阻（Ω）与压强（kPa）。关系须严格单调，区间内线性插值，区间外不外推。
- 读取代码可按 [连接](common/ble.mjs) → [拆帧](common/protocol.mjs) → [换算与记录](common/measurement.mjs) → [界面](pages/index/index.vue) → [三维绘制](components/ResponseVisual.vue) → [导出](common/export.mjs) 的顺序。

## 可选的 Windows 自动检查

PowerShell 中将 FLEXPRESS_HX 设置为本机 HBuilderX 安装目录。脚本使用随附的 Windows 编译器，生成 App 资源和网页预览，不执行签名。

```powershell
$env:FLEXPRESS_HX = 'C:\HBuilderX'
node automation/build.mjs app
node automation/build.mjs h5
python -m http.server 8765 --bind 127.0.0.1 --directory unpackage/dist/build/h5
```

保持本地服务运行，在本目录另一终端运行 `node automation/check-ui.mjs`。需要本机安装 Chrome 或 Edge。检查覆盖演示曲线、统计、标定提示和横向溢出。
