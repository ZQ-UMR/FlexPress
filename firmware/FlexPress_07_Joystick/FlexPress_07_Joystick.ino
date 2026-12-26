/*
 * FlexPress_07_Joystick：HW-504摇杆独立测试，新建版本。
 * 原来的电阻采集、BLE程序和测试记录均保留；本程序不计算电阻或压力。
 *
 * 接线（断开USB后操作）：
 *   摇杆 GND -> ESP32 GND；摇杆 +5V -> ESP32 3V3（本次不接5V）。
 *   摇杆 VRx -> ADS1115 A0；VRy、SW暂时不接。
 *   A0必须与原两只100k电阻的分压点断开。
 *   ADS1115 VDD -> 3V3；GND和ADDR -> GND；SDA -> GPIO21；SCL -> GPIO22。
 *   ADS1115 A1 -> 同一个3V3节点，实测摇杆供电。
 *
 * USB串口：115200波特率。Arduino串口绘图器也可以显示下面的带名称数值。
 * 采样：每50ms一组，目标20Hz；A1和A0依次转换，不是同时采样。
 * BLE名称：FP_JOY_01，与正式电阻设备FP_01区分。
 * BLE服务/特征UUID沿用硬件项目，但采用独立J消息，不发送伪造的R电阻消息。
 * 示例 J,12,1650,500\n：序号12，VRx电压1650mV，位置500/1000（50.0%）。
 * 原电阻接收器/手机App只识别R消息，本版本不能直接用于它们的电阻曲线。
 */
#include <Wire.h>                 // I2C通信
#include <Adafruit_ADS1X15.h>      // ADS1115驱动，使用已安装的库
#include <BLEDevice.h>            // ESP32支持包自带BLE，不需要另装ArduinoBLE
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <math.h>

const unsigned long SAMPLE_PERIOD_MS = 50;
const char* SERVICE_UUID = "7b8e0001-2a11-4f89-a121-001122334455";
const char* DATA_UUID = "7b8e0002-2a11-4f89-a121-001122334455";
Adafruit_ADS1115 ads;
BLECharacteristic* dataCharacteristic = nullptr;
volatile bool connected = false;
volatile bool restartAdvertising = false;
uint16_t sequenceNumber = 0;      // 0到65535循环，每次采样尝试加1

class ConnectionCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer*) override { connected = true; }
  void onDisconnect(BLEServer*) override {
    connected = false;
    restartAdvertising = true;   // 在主循环中重新广播，便于再次连接
  }
};

// 更新蓝牙可读值；电脑/手机订阅Notify后才会收到主动通知。
void sendMessage(const char* message) {
  dataCharacteristic->setValue(message);
  if (connected) dataCharacteristic->notify();
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Wire.begin(21, 22);
  Wire.setClock(100000);
  Wire.setTimeOut(100);
  if (!ads.begin(0x48, &Wire)) {
    Serial.println("ERROR: ADS1115 not found. Unplug USB before checking wiring.");
    while (true) delay(1000);
  }
  // 正负4.096V是ADC的转换量程，并不允许输入超过本次的3.3V供电。
  // 此档每个计数为0.000125V，computeVolts负责换算。
  ads.setGain(GAIN_ONE);
  ads.setDataRate(RATE_ADS1115_128SPS);

  BLEDevice::init("FP_JOY_01");
  BLEServer* server = BLEDevice::createServer();
  server->setCallbacks(new ConnectionCallbacks());
  BLEService* service = server->createService(SERVICE_UUID);
  dataCharacteristic = service->createCharacteristic(
      DATA_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  dataCharacteristic->addDescriptor(new BLE2902());
  dataCharacteristic->setValue("WAIT\n");
  service->start();
  BLEAdvertising* advertising = BLEDevice::getAdvertising();
  advertising->addServiceUUID(SERVICE_UUID);
  advertising->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.println("FP_JOY_01 ready; voltage/position test only; target=20Hz.");
}

void loop() {
  if (restartAdvertising) {
    restartAdvertising = false;
    delay(200);
    BLEDevice::startAdvertising();
  }
  static unsigned long lastSample = 0;
  if (millis() - lastSample >= SAMPLE_PERIOD_MS) {
    lastSample = millis();       // 延迟时不补发旧样本
    uint16_t seq = sequenceNumber++;
    Wire.beginTransmission(0x48);
    if (Wire.endTransmission() != 0) {
      Serial.println("ERROR:I2C");
      sendMessage("ERR,I2C\n");
    } else {
      int16_t rawSupply = ads.readADC_SingleEnded(1);
      int16_t rawX = ads.readADC_SingleEnded(0);
      float supply = ads.computeVolts(rawSupply);
      float voltage = ads.computeVolts(rawX);

      if (!isfinite(supply) || supply < 2.7f || supply > 3.6f || rawSupply >= 32760) {
        Serial.println("ERROR:SUPPLY; check A1 and 3V3 wiring");
        sendMessage("ERR,SUPPLY\n");
      } else if (!isfinite(voltage) || rawX >= 32760 || voltage < -0.02f || voltage > supply + 0.02f) {
        Serial.println("ERROR:RANGE; check VRx and A0 wiring");
        sendMessage("ERR,RANGE\n");
      } else {
        // 电位器输出电压占供电的比例：居中通常约50%，两端接近0%/100%。
        // 这是电气位置比例，没有测量电位器总阻值，也不是压力值。
        // 端点附近允许很小的测量误差；仅把位置比例限制在0到100%，保留原电压。
        float fraction = voltage / supply;
        if (fraction < 0.0f) fraction = 0.0f;
        if (fraction > 1.0f) fraction = 1.0f;
        unsigned int positionPermille = (unsigned int)lroundf(fraction * 1000.0f);
        int millivolts = (int)lroundf(voltage * 1000.0f);
        char message[24];
        // 最大正常帧少于默认20字节通知载荷，无需扩大MTU。
        snprintf(message, sizeof(message), "J,%u,%d,%u\n", seq, millivolts, positionPermille);
        sendMessage(message);
        Serial.printf("VRx_V:%.4f\tSupply_V:%.4f\tPosition_pct:%.1f\n",
                      voltage, supply, fraction * 100.0f);
      }
    }
  }
  delay(1);                     // 让出CPU，不用长delay阻塞蓝牙
}
