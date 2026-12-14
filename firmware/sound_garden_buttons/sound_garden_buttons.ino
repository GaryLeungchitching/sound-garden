// FireBeetle 2 ESP32-E: normally-open buttons connect GPIO to GND.
// One line per stable press, 115200 baud, 8N1.
struct Button {
  uint8_t pin;
  const char* command;
  int stableLevel = HIGH;
  int rawLevel = HIGH;
  unsigned long changedAt = 0;
};

Button buttons[] = {
  {21, "WEST_GATE"},
  {22, "OLD_GATE"},
  {25, "CIVIL_HALL"},
  {26, "PLANT"},
};
constexpr unsigned long debounceMs = 50;
constexpr char readyMessage[] = "SOUND_GARDEN_READY";

void setup() {
  Serial.begin(115200);
  for (auto& button : buttons) {
    pinMode(button.pin, INPUT_PULLUP);
    button.stableLevel = button.rawLevel = digitalRead(button.pin);
    button.changedAt = millis();
  }
  Serial.println(readyMessage);
}

void loop() {
  // Let the computer confirm the firmware without resetting the board.
  if (Serial.read() == '?') {
    Serial.println(readyMessage);
  }

  const unsigned long now = millis();
  for (auto& button : buttons) {
    const int level = digitalRead(button.pin);
    if (level != button.rawLevel) {
      button.rawLevel = level;
      button.changedAt = now;
    }
    if (level != button.stableLevel && now - button.changedAt >= debounceMs) {
      button.stableLevel = level;
      if (level == LOW) {
        Serial.println(button.command);
      }
    }
  }
  delay(5);
}
