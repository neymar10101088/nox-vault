# Nox Vault · Nox 形象与界面

Nox 是一只戴着淡紫色包耳耳机、穿着同色连帽衫的黑猫。看板沿用原头像的薄荷绿瞳孔、深色绒毛与紫色边缘光。浅色界面保留留白，深色界面以深紫和薄荷绿标出操作与状态。

![真实组件渲染的桌宠投喂过程](screenshots/nox.gif)

| 使用位置 | 素材 |
| --- | --- |
| 武器库投喂横幅 | [用户提供的原始头像](../apps/web/public/brand/portrait.png) |
| 桌面猫咪、投喂窗与设置预览 | [Nox 全身透明图](../apps/web/public/brand/mascot.png) |
| 看板、托盘与程序图标 | [小尺寸矢量猫头像](../apps/web/public/brand/nox.svg) |
| 桌面交互 | [分层与状态](../apps/web/src/desktop/Nox.tsx)、[动效](../apps/web/src/desktop/nox.css) |
| Windows | [应用图标](../apps/desktop/windows/armory.ico)、[托盘](../apps/desktop/windows/tray.png)、[安装向导侧图](../apps/desktop/windows/welcome.bmp) |

## 交互

- Nox 闲置 5 秒后趴在细细的淡紫色边缘，爪子搭在边上，露出耳机、耳朵和薄荷绿眼睛。靠近可唤醒。鼠标点击范围随实际外形缩小。
- 拖入链接或截图时，Nox 先低头吸气，嘴角展开后下巴再落下。松手时会沿用上一帧的姿势，图片或链接随气流缩进嘴里，吞下后脸颊鼓起、点头回弹。拖开时顺势合嘴。可观看[高帧率预览](screenshots/nox.mp4)。截图要先确认，选择视觉模型时会显示接收方。
- 桌宠的头、尾巴、眼睛和嘴巴分层控制。可以在桌面设置中关闭动效，或右键托盘取消“显示桌面猫咪 · Nox”。隐藏时，快捷键和本地工具库继续工作。
- 界面语言默认中文。看板右上角的 **EN / 中文** 可切换，原帖、网址、用户添加的材料与命令保留原文。

[中文看板](screenshots/board.png) · [英文看板](screenshots/board-en.png) · [暗色模式](screenshots/dark.png) · [投喂窗](screenshots/quick.png) · [英文投喂窗](screenshots/quick-en.png) · [桌面设置](screenshots/desktop-settings.png)

## 全身图生成记录

原图由用户作为个人 IP 提供。使用内置图像生成工具，以原头像为参照生成透明背景的全身坐姿图。下文是该图的生成提示词。分层、表情、拖放动作和应用图标在项目内实现。运行 Nox Vault 不会调用图像生成服务。源码包包含个人形象原图及衍生素材，对外分享前请检查是否愿意公开这些文件。

> Use the attached portrait as the exact design reference for the user's own personal black kitten mascot. Create ONE production quality transparent full-body character render, square format. Outpaint into a complete adorable tiny seated plush kitten mascot, straight-on and symmetrical with its enormous head occupying the upper 69% and short compact body below. Preserve exactly the velvety midnight-black fluffy fur, plump cheeks, very large luminous mint turquoise irises with huge black pupils and pin white glints, friendly small closed black W smile and tiny triangular nose, two sharp black fluffy ears sticking up, satin metallic lavender OVER EAR headphones with thick padding and curved headband and hoodie in soft lilac purple cotton with two drawstrings as seen in reference. Tiny black round kitten forepaws visible peeking out of hoodie sleeves, two cute short black furry feet, a little curved fluffy black tail peeking at lower right. Clear, neat plush toy silhouette, sitting upright, looking straight into camera. High-end 3D collectible character render, exquisite short soft fur strands with a subtle lilac edge light, clean centered design, very readable at 120px. Keep true to the color palette and friendly happy neutral expression of the supplied reference. Keep EVERY part inside the frame including ears and tail with a narrow 4% transparent margin all around. Background entirely transparent, NO platform, NO scene, NO colored background or glow outside silhouette, no shadows on floor, no typography, no logo, no separate accessories or illustrations, NO frame, just the cutout.

## 本地重建

已生成的资源可直接使用。要更换形象，需先校对头部、耳朵、尾巴和嘴部与图中的位置，再运行图标与预览脚本。生成动画预览时需要本机 FFmpeg 与 Chromium。

```sh
node scripts/icons.mjs
node scripts/welcome.mjs
npm run build
node scripts/pet-preview.mjs
```
