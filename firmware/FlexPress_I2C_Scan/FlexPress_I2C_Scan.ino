#include <Wire.h>

// PCB通信检查：GPIO21为SDA，GPIO22为SCL。
// 不需要安装ADS1115库，也不需要连接电阻或传感器。
void setup() {
  Serial.begin(115200);
  delay(1000);
  Wire.begin(21, 22);
  Wire.setClock(100000);
  Wire.setTimeOut(50);
  Serial.println("FlexPress PCB I2C test: SDA=21 SCL=22");
}

void loop() {
  static unsigned long round = 0;
  unsigned int count = 0;
  bool adsFound = false;
  Serial.printf("SCAN %lu\n", ++round);
  // 对每个有效I2C地址发送请求，返回0表示设备应答。
  for (uint8_t address = 1; address < 127; ++address) {
    Wire.beginTransmission(address);
    uint8_t error = Wire.endTransmission();
    if (error == 0) {
      Serial.printf("FOUND 0x%02X\n", address);
      ++count;
      if (address == 0x48) adsFound = true;
    }
  }
  Serial.printf("RESULT devices=%u ADS1115_0x48=%s\n", count,
                adsFound ? "FOUND" : "NOT_FOUND");
  // 周期扫描，便于判断通信是否持续稳定。
  delay(2000);
}
