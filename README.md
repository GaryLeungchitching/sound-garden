# 声生未来 · 声音花园

一段声音，一朵花，一座共同生长的未来花园。

《声生未来》是以未来校园为主题的互动作品。选择校园地点，录下一段声音，网页会将声音的响度和基频转化为数字花的大小、颜色与纹理。多人可以在同一设备上依次参与，将各自的花汇聚成一座花园。

## 在线体验

打开 **[声音花园](https://garyleungchitching.github.io/sound-garden/)**，选择二校门、西门或新土木馆，进入花园并按提示录音。浏览器会请求麦克风权限。作品提供声音解析、花朵回听、花园画面保存、三维画面和概念宣传片。

声音和花园保存在访客自己的浏览器中，各设备上的花园各自独立。更换浏览器或清理浏览器站点数据后，原有存档可能无法显示，可在声音解析页导出录音存档备份。

## 本机运行和实体按钮

Windows 安装 Python 3 后，双击 `启动声音花园.bat`，或在项目目录运行 `python launch_sound_garden.py`，然后打开 <http://127.0.0.1:8765/index.html>。保持启动窗口开启，结束时按 Ctrl+C。

实体按钮版本使用 FireBeetle 2 ESP32-E、四个常开按钮和 USB 连接。将 `firmware/sound_garden_buttons/sound_garden_buttons.ino` 烧录到开发板，首次运行前安装 `python -m pip install --user pyserial==3.5`，然后双击 `启动声音花园_实体按钮.bat`。默认端口为 COM3，其他端口可通过 `python launch_sound_garden.py --serial-port COM4` 指定。设备接线、端口、按钮模拟器及录音分析说明见 [使用说明](声音花园_第一个原型_使用说明.md)。

在线网页可使用浏览器交互。实体按钮需要在本机运行 Python 串口服务。

## 项目文件

- `index.html` 和 `声音花园_音量条原型.html` 是校园地图和花园页面入口。
- `声音花园_录音分析.js`、`声音花园_共创画布.js` 及其他 JavaScript / CSS 文件实现声音处理、花朵渲染、场景、展馆和动画。
- `launch_sound_garden.py`、`button_serial.py` 和 `firmware/` 实现本机服务与实体按钮通信。
- `assets/` 保存网页使用的图像、音效、地图数据和 Three.js。
- `film/` 保存宣传片制作脚本与素材，仓库根目录包含适合在线播放的 720p 版 30 秒和 40 秒宣传片。原始高清成片保存在 `视频原片/` 的分片中。
- `scripts/` 包含地图、音效及硬件示意图的制作脚本和网页检查脚本，`展示材料/` 包含作品概念图、流程图和接线示意。
- [AI 贡献声明](展示材料/声生未来_AI贡献声明.docx) 说明作者与 Codex 在 Vibe Coding 过程中的分工。
- [现场答辩问答](展示材料/声生未来_现场答辩问答.md) 整理作品理念、系统原理、实现边界与未来愿景。

## 声音与视觉

程序以约 20 毫秒为间隔分析声音。有效发声段的平均相对响度影响花朵大小，可靠基频的不同分位数参与花色计算，随时间变化的响度和音高参与生成花瓣纹理。花型由参与者在录音前选择。

如需恢复原始高清宣传片，下载完整仓库后在项目根目录运行 `python scripts/restore_original_videos.py`。原片会保存在 `视频原片/` 文件夹中，根目录的网页播放版本不受影响。宣传片制作过程中的图像、音频和画面片段保存在 `film/素材分片/`，运行 `python scripts/restore_film_assets.py` 可将它们还原到 `film/` 中。

## 素材与致谢

校园地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) 使用。地图依据本地地理数据重新绘制。三维渲染使用 [Three.js r170](https://github.com/mrdoob/three.js/tree/r170)，许可证见 `assets/three-0.170.0/LICENSE`。

未来校园场景及部分宣传视觉使用图像生成工具制作。作品的构思和交互由作者提出并迭代，代码由作者通过与 OpenAI Codex 协作完成。
