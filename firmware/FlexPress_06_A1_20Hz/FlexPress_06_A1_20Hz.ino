/*
 * 实验：ADS1115电压 -> 上方电阻估算 -> BLE发送。
 * 接线保持不动：3V3--未知电阻Rx--A0节点--参考电阻Rref--GND。
 * 当前Rx、Rref均为标称100kΩ；以后用传感器替换上方Rx。
 * ESP32 GPIO21接SDA，GPIO22接SCL；ADS1115 VDD接3V3，ADDR接GND。
 * 供电由A1逐组实测；参考电阻仍为参数，有实测值后再修改。
 * A1只能接同一3V3供电节点，不能接USB 5V或VIN。A0/A1依次转换，并非同时采样。
 * V3：A1接分压电源3V3；A0接分压中点；每50ms测量一组，目标20Hz。
 * USB记录时间、两通道原始值、电压、电阻；BLE保持R,序号,电阻欧姆\n协议。
 * 这是入门演示协议，软件接收器必须同步使用本目录提供的新程序。
 */
#include <Wire.h>
#include <Adafruit_ADS1X15.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <math.h>

const unsigned long SAMPLE_PERIOD_MS = 50; // 目标20组/秒，实际速率由日志验证。
const float MIN_SUPPLY_V = 2.7f; // 本项目3.3V供电的合理性检查，不是芯片完整规格。
const float MAX_SUPPLY_V = 3.6f;
const float RREF_OHM = 100000.0f;   // 下方参考电阻的标称值；有实测值时填实测值。
const char* SERVICE_UUID = "7b8e0001-2a11-4f89-a121-001122334455";
const char* DATA_UUID = "7b8e0002-2a11-4f89-a121-001122334455";
Adafruit_ADS1115 ads;
BLECharacteristic* dataCharacteristic;
volatile bool connected = false;
volatile bool restartAdvertising = false;
uint16_t sequenceNumber = 0;  // 16位序号0~65535，随后回到0；每次采样尝试加1（含异常）。

class Callbacks : public BLEServerCallbacks {
  void onConnect(BLEServer*) override { connected = true; }
  void onDisconnect(BLEServer*) override {
    connected = false;
    restartAdvertising = true;
  }
};

void setup() {
  Serial.begin(115200);
  delay(500);
  Wire.begin(21, 22);
  Wire.setClock(100000);
  Wire.setTimeOut(100);
  if (!ads.begin(0x48, &Wire)) {
    Serial.println("ERROR: ADS1115 not found. Unplug USB before checking wiring.");
    while (true) { delay(1000); }
  }
  ads.setGain(GAIN_ONE);                 // 正负4.096V转换量程；输入仍不可超过VDD。
  ads.setDataRate(RATE_ADS1115_128SPS);  // 转换速率，不是BLE发送频率。

  BLEDevice::init("FP_01");
  BLEServer* server = BLEDevice::createServer();
  server->setCallbacks(new Callbacks());
  BLEService* service = server->createService(SERVICE_UUID);
  dataCharacteristic = service->createCharacteristic(
      DATA_UUID, BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY);
  dataCharacteristic->addDescriptor(new BLE2902());  // 电脑通过它订阅通知。
  dataCharacteristic->setValue("WAIT\n");           // 首次测量前不伪造电阻值。
  service->start();
  BLEAdvertising* advertising = BLEDevice::getAdvertising();
  advertising->addServiceUUID(SERVICE_UUID);
  advertising->setScanResponse(true);
  BLEDevice::startAdvertising();
  Serial.printf("FP_01 V3 ready; A1 measures supply; target=20Hz; Rref_parameter=%.0f ohm\n", RREF_OHM);
  Serial.println("seq,time_ms,raw_A0,raw_A1,voltage_A0_V,supply_A1_V,resistance_ohm,status");
}

void loop() {
  if (restartAdvertising) {
    restartAdvertising = false;
    delay(200);
    BLEDevice::startAdvertising();  // 断线后重新广播，允许电脑再次连接。
  }
  static unsigned long lastSample = 0;
  if (millis() - lastSample >= SAMPLE_PERIOD_MS) {  // 50ms调度一次；超时不追赶连发，避免伪造均匀采样。
    lastSample = millis();
    uint16_t seq = sequenceNumber++;
    char message[32];
    Wire.beginTransmission(0x48);
    if (Wire.endTransmission() != 0) {
      snprintf(message, sizeof(message), "ERR,I2C\n");
      Serial.println("ERROR: I2C device not responding");
    } else {
      // 先测供电，再测分压。每次读取会等待该通道完成转换。
      int16_t rawSupply = ads.readADC_SingleEnded(1);
      float supply = ads.computeVolts(rawSupply);
      unsigned long sampledAt = millis(); // A0转换启动前的设备时间
      int16_t raw = ads.readADC_SingleEnded(0);
      float voltage = ads.computeVolts(raw);
      // 分压公式：V=A0=VDD*Rref/(Rx+Rref)，移项得到下面的电阻公式。
      // 不把无效值钳制为100kΩ：近零、近电源及超范围读数应报告异常。
      if (supply < MIN_SUPPLY_V || supply > MAX_SUPPLY_V || rawSupply >= 32760) {
        snprintf(message, sizeof(message), "ERR,SUPPLY\n");
        Serial.printf("%u,%lu,%d,%d,%.6f,%.6f,nan,SUPPLY\n", seq, sampledAt, (int)raw, (int)rawSupply, voltage, supply);
      } else if (raw >= 32760 || voltage <= 0.005f || voltage >= supply - 0.005f) {
        snprintf(message, sizeof(message), "ERR,RANGE\n");
        Serial.printf("%u,%lu,%d,%d,%.6f,%.6f,nan,RANGE\n", seq, sampledAt, (int)raw, (int)rawSupply, voltage, supply);
      } else {
        float resistance = RREF_OHM * (supply / voltage - 1.0f);
        if (!isfinite(resistance) || resistance < 0 || resistance > 10000000.0f) {
          snprintf(message, sizeof(message), "ERR,RANGE\n");
          Serial.printf("%u,%lu,%d,%d,%.6f,%.6f,nan,RANGE\n", seq, sampledAt, (int)raw, (int)rawSupply, voltage, supply);
        } else {
          // 示例：R,12,99600\n，表示第12帧、99600欧姆。
          // 采用紧凑文本，最长仍低于默认20字节通知载荷，无需协商更大MTU。
          snprintf(message, sizeof(message), "R,%u,%.0f\n", seq, resistance);
          Serial.printf("%u,%lu,%d,%d,%.6f,%.6f,%.1f,OK\n", seq, sampledAt, (int)raw, (int)rawSupply, voltage, supply, resistance);
        }
      }
    }
    // 无论电脑是否连接都更新可读取值；连接且订阅后才会收到Notify通知。
    dataCharacteristic->setValue(message);
    if (connected) { dataCharacteristic->notify(); }
  }
  delay(1); // 让出CPU，避免主循环忙等；不决定采样周期。
}
