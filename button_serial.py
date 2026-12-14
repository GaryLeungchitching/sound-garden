import threading
import time

import serial


BAUD_RATE = 115200
READY = b"SOUND_GARDEN_READY"


class SerialButtonReader(threading.Thread):
    def __init__(self, port, publish_button):
        super().__init__(daemon=True)
        self.port = port
        self.publish_button = publish_button
        self.stop_requested = threading.Event()

    def close(self):
        self.stop_requested.set()
        self.join(timeout=2)

    def run(self):
        last_error = None
        while not self.stop_requested.is_set():
            connection = serial.Serial(baudrate=BAUD_RATE, timeout=0.2, write_timeout=0.5)
            connection.port = self.port
            # Keep the USB bridge from holding the ESP32 in reset or download mode.
            connection.dtr = False
            connection.rts = False
            try:
                with connection:
                    last_error = None
                    print(f"串口 {self.port} 已打开，正在确认声音花园固件。", flush=True)
                    self.read_buttons(connection)
            except OSError as error:
                if str(error) != last_error and not self.stop_requested.is_set():
                    last_error = str(error)
                    print(f"串口 {self.port} 暂不可用。请检查 USB 连接并关闭串口监视器。\n{error}", flush=True)
                self.stop_requested.wait(2)

    def read_buttons(self, connection):
        confirmed = False
        next_probe = time.monotonic()
        warning_at = next_probe + 4
        frame = bytearray()
        overflow = False
        while not self.stop_requested.is_set():
            now = time.monotonic()
            if not confirmed and now >= next_probe:
                connection.write(b"?")
                next_probe = now + 1
            if not confirmed and now >= warning_at:
                print(f"串口 {self.port} 暂未收到固件响应，正在重试。", flush=True)
                warning_at = float("inf")

            for byte in connection.read(min(256, connection.in_waiting) or 1):
                if byte != 10:  # LF terminates a message, including Arduino's CRLF.
                    if len(frame) < 64:
                        frame.append(byte)
                    else:
                        overflow = True
                    continue

                if not overflow:
                    message = bytes(frame).removesuffix(b"\r")
                    if message == READY and not confirmed:
                        confirmed = True
                        print(f"实体按钮已连接（{self.port}，{BAUD_RATE}）。", flush=True)
                    elif confirmed:
                        command = message.decode("ascii", errors="replace")
                        if self.publish_button(command):
                            print(f"实体按钮：{command}", flush=True)
                frame.clear()
                overflow = False
