# 南京市金陵中学本部 · 3D 校园沙盘

[打开沙盘](https://another1332.github.io/jinling-campus-3d/) · [下载独立网页](https://github.com/aNother1332/jinling-campus-3d/raw/refs/heads/main/docs/index.html)

本项目为非官方校园模型。4.0 采用透视相机，手机竖屏沿校园长边取景。使用支持 WebGL 2 的浏览器即可体验，无需登录。双击建筑可聚焦，再双击返回全景。

![校园全景](Campus.jpg)

| 操作 | 电脑 | 手机 |
| --- | --- | --- |
| 旋转 | 鼠标左键拖动 | 单指拖动 |
| 平移 | 鼠标右键拖动 | 双指平移 |
| 缩放 | 滚轮 | 双指捏合 |
| 聚焦或恢复全景 | 双击，Esc 也可复位 | 双击 |

## 本地运行和发布

直接打开 `docs/index.html` 即可离线运行。修改源码后，在项目根目录使用 Node.js 20 以上版本运行以下命令。

```sh
npm ci
npm run build
```

将生成的 `docs/index.html` 和源码一起提交到 `main` 分支，GitHub Pages 会从 `/docs` 发布。

## 数据与素材

- 地图数据来自 [© OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，[data.json](data.json) 按 ODbL 1.0 提供。
- 使用 [Three.js](https://threejs.org/) 渲染，MIT 许可随网页附带。纹理与环境光来自 [Poly Haven](https://polyhaven.com/license)，采用 CC0。
- 建筑尺寸和外观部分依据影像估算，可能与校园现状有差异。详见[建模参考与校核说明](REFERENCES.txt)。
