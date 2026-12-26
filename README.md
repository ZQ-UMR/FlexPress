# FlexPress · 可穿戴柔性压力传感器

[![Checks](https://github.com/ZQ-UMR/FlexPress/actions/workflows/checks.yml/badge.svg)](https://github.com/ZQ-UMR/FlexPress/actions/workflows/checks.yml) [![MIT](https://img.shields.io/badge/license-MIT-147c72)](LICENSE)

用铜箔和碳膜制作一枚柔性传感器，按下时电阻减小，松开后逐渐恢复。自制 PCB 上的 ADS1115 采集分压，ESP32 算出电阻并通过低功耗蓝牙发送给 Android 手机。手机同步显示电阻曲线和随按压起伏的三维峰面。

<p align="center">
  <img src="docs/images/assembly.png" width="40%" alt="按压传感器与采集板">
  <img src="docs/images/monitor.png" width="40%" alt="手机端监测界面">
</p>

**能测到什么？** 一个采样点的电阻和相对变化。三维峰高表示响应强弱，无法定位手指。要显示有物理单位的压力，需要给具体样品做载荷和面积标定。

## 先跑一次实测数据

安装 Node.js 24 和 Python 3.10 以上版本。在终端执行以下命令，离线分析无需开发板、手机或第三方库。

```sh
git clone https://github.com/ZQ-UMR/FlexPress.git
cd FlexPress
node tools/replay.mjs
python tools/sensor.py
npm --prefix mobile test
```

若系统使用 python3，请将 python 换成 python3。回放脚本把 [301 条蓝牙记录](data/bench/resistance_ble_20261127_000607.csv) 还原成数据帧，交给 App 的解析器和测量模块，逐条核对序号与显示值。参考结果为 **99.715 kΩ、19.96 Hz、0 条显示偏差**。传感器脚本另行分析五组 R–t 和五对 I–V 数据。

## 从材料到手机

| 阶段 | 操作与验收 | 入口 |
|---|---|---|
| 1 · 传感器 | 制作叉指电极，贴合压敏层，观察按压与释放 | [制作和测试](docs/fabrication.md) |
| 2 · 硬件 | 两只 100 kΩ 电阻分压，先确认 A0 约为 A1 一半，再焊板 | [材料、原理图、PCB 和 Gerber](hardware/README.md) |
| 3 · 固件 | 找到 0x48，检查 3.3 V，烧录 20 Hz 电阻采集程序 | [四个 Arduino 工程](firmware) · [烧录步骤](docs/integration.md) |
| 4 · 手机 | 构建 uni-app，连接 FP_01，记录、导出数据 | [Android 源码及构建](mobile/README.md) |
| 5 · 联调 | 固定电阻检查读数，摇杆检查动态显示，最后换真实样品 | [协议和排障](docs/integration.md) · [实验记录](data/bench) |

![按压与释放响应](docs/images/response.png)

## 版本与复用

本次整理采用 FlexPress V4 底板、A1 供电补偿固件和手机端 1.3.0。版本号分别管理。仓库提供源码和实验资料，Android 安装包需自行签名构建。

由传感器制造、硬件和软件三个小组共同完成。自有代码、设计、图片和实验数据按 [MIT](LICENSE) 发布，复用时请保留版权及许可声明。第三方库和开发工具遵循各自许可，随附 [Vue 和 Three.js 许可](mobile/static/licenses)。欢迎提交 [复现实验和改进](CONTRIBUTING.md)。
