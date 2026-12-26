# 烧录、蓝牙协议与整机联调

## 1. 先把测量链路分段检查

按[接线表](../hardware/README.md)接线。Arduino IDE 安装 esp32 by Espressif Systems 3.3.10、Adafruit ADS1X15 2.6.2 和 Adafruit BusIO 1.17.4。选 ESP32 Dev Module 和插拔时出现的端口。每次打开对应文件夹内的同名 .ino，上传后用 115200 波特率观察串口。每次烧录都会覆盖上一次程序。

| 顺序 | 烧录程序 | 观察结果 |
|---|---|---|
| ① | [扫描](../firmware/FlexPress_I2C_Scan) | 找到 0x48，见[扫描记录](../data/bench/scan.txt) |
| ② | [测电源](../firmware/FlexPress_A1_Voltage) | A1 接 3V3，历史读数约 3.33 V，见[记录](../data/bench/a1_samples.csv) |
| ③ | [正式采集](../firmware/FlexPress_06_A1_20Hz) | R1 和 J4 各接 100 kΩ，A0 约 1.66 V，手机连接 FP_01 |
| ④ | 保留正式程序 | 断电将 J4 换为真实样品，按下时 A0 升高、电阻降低，松开回升 |

如已配置 Arduino CLI，在仓库根目录编译并上传正式程序，COM名替换为实际端口。

```sh
arduino-cli board list
arduino-cli compile --fqbn esp32:esp32:esp32 firmware/FlexPress_06_A1_20Hz
arduino-cli upload -p COM名 --fqbn esp32:esp32:esp32 firmware/FlexPress_06_A1_20Hz
```

ADS1115 增益 GAIN_ONE 对应 ±4.096 V 转换量程，本板模拟输入保持在 GND 与 3V3 之间。转换速率 128 SPS，A1、A0 依次转换，程序每 50 ms 调度一组。开机串口标记 V3 指采集程序版本，V4 指底板。

## 2. 开发自己的接收端

在 [Android App](../mobile/README.md) 内扫描并连接，发现服务后先注册通知回调，再订阅数据特征的 Notify。

| 项目 | 值 |
|---|---|
| 广播名称 | FP_01 |
| 服务 | `7b8e0001-2a11-4f89-a121-001122334455` |
| 数据特征 | `7b8e0002-2a11-4f89-a121-001122334455`，Read / Notify |
| 编码 | ASCII，逗号分隔，LF 结束 |

一行 `R,12,99715\n` 表示序号 12、电阻 99715 Ω。按换行拆包，保留末尾半行。序号按采样尝试递增，65535 后回到 0，重连时清空旧缓存。WAIT 表示等待，ERR 帧标记异常，在曲线上留断点。参考 [解析器](../mobile/common/protocol.mjs)。

[USB 记录](../data/bench/V3_USB_20261127_000519.csv) 和 [BLE 记录](../data/bench/resistance_ble_20261127_000607.csv) 来自不同时间段，分别验证分压换算和传输，不能按行一一配对。手机接收时间包含传输延迟。要估计材料响应时间，应使用带仪器时间的 R–t 数据。

## 3. 还没有传感器时如何测试动态显示

<img src="images/joystick.jpg" width="330" alt="用摇杆模拟动态输入">

仅在面包板上，断电将 A0 与原分压节点分离。HW-504 的 GND 接共地，标有 +5V 的供电脚在此接 **3V3**，VRx 接 A0，VRy 和 SW 留空。A1 保持接 3V3。烧录[独立摇杆程序](../firmware/FlexPress_07_Joystick)，连接 FP_JOY_01。J 帧依次给出序号、毫伏值和千分位位置，见[手机记录](../data/bench/PHONE_REAL_JOYSTICK.csv)。测试结束后恢复分压电路并重新烧录正式程序。

## 4. 排障顺序

| 现象 | 检查 |
|---|---|
| 找不到 0x48 或 ERR,I2C | 断电核对 SDA/SCL、共地、ADDR 和焊点 |
| ERR,SUPPLY | 比较 A1 与 TP1，检查 2.7–3.6 V 保护范围及饱和 |
| ERR,RANGE | 检查 J4 开路、R1 漏焊、分压过低或超出固件 10 MΩ 上限 |
| 手机搜不到 | 确认已烧录正式程序、蓝牙权限已开，断开电脑或其他手机的连接 |
| 已连接但没有曲线 | 核对通知订阅、行尾和错误帧，先换回已知电阻 |
| 曲线跳变 | 固定引线，分别测试轻拉导线和按压传感器，排查接触变化 |
