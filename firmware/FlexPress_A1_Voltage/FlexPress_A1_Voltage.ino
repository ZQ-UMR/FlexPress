#include <Wire.h>
#include <Adafruit_ADS1X15.h>

Adafruit_ADS1115 ads;

void setup() {
  Serial.begin(115200);
  delay(1000);
  // PCB已将SDA接GPIO21、SCL接GPIO22，A1接同一3.3V电源。
  Wire.begin(21, 22);
  Wire.setClock(100000);
  Wire.setTimeOut(100);
  if (!ads.begin(0x48, &Wire)) {
    Serial.println("ERROR,ADS1115_NOT_FOUND");
    while (true) delay(1000);
  }
  // 正负4.096V转换量程，覆盖3.3V；实际输入仍不得高于VDD。
  ads.setGain(GAIN_ONE);
  ads.setDataRate(RATE_ADS1115_128SPS);
  Serial.println("FlexPress A1 supply voltage test; gain=+/-4.096V");
  Serial.println("seq,time_ms,raw_A1,voltage_A1_V,status");
}

void loop() {
  static unsigned long sequence = 0;
  Wire.beginTransmission(0x48);
  if (Wire.endTransmission() != 0) {
    Serial.println("ERROR,I2C_NO_ACK");
  } else {
    // 单端测量：A1相对于ADS1115 GND的电压。
    int16_t raw = ads.readADC_SingleEnded(1);
    float voltage = ads.computeVolts(raw);
    Serial.printf("%lu,%lu,%d,%.6f,%s\n", sequence++, millis(), raw,
                  voltage, (voltage >= 3.0f && voltage <= 3.6f)
                  ? "SUPPLY_IN_EXPECTED_RANGE" : "CHECK_SUPPLY_OR_A1");
  }
  delay(200); // 每秒约5次，便于串口观察。
}
