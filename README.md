# PhilTrace Lens · 语义透镜

**同一句里的两个 reason，能译成同一个词吗？**

> … for which **reason** law is **reason** without desire.
>
> Aristotle, [*Politics*, William Ellis 英译本，第 7029 行](https://github.com/cy-7/PhilTrace/blob/4389d50653255bdc2a69af5d00b6d3e3be05e1b0/corpus/ancient/Aristotle_Politics.txt#L7029)

第一处 *for which reason* 承接前文，可整体译作“因此”。第二处 *reason without desire* 则把法律比作不受欲望左右的理性。

读英文哲学文献时，全文检索能找到所有命中。接下来更费时间的是逐条比对语境，决定哪些句子值得一起读。语义透镜把**每一次用词**标成一个点，让读者自己圈选、对照，再回到原句核查。

[下载离线 HTML](https://github.com/cy-7/PhilTrace-Lens/releases/download/v0.3.0/PhilTrace-Lens.html) · [47 秒中文演示](https://github.com/cy-7/PhilTrace-Lens/releases/download/v0.3.0/PhilTrace-Lens.mp4) · [下载 DeepSeek Harness 插件](https://github.com/cy-7/PhilTrace-Lens/releases/download/v0.3.0/PhilTrace-Lens-DSH.zip)

![语义透镜打开《政治学》的第二个 reason，橘点对应当前选词，浮框概括圈内用例](preview.png)

## 一分钟试读

下载后在电脑上用新版 Chrome 打开 `PhilTrace-Lens.html`，无需登录、安装或提供 API Key。也可下载本仓库的 ZIP，解压后打开同名文件。

1. **换一次用词。** 首屏选中第二个 reason。点左下角「切换到同句第 1 处」，看同一个拼写在另一批句子里如何使用。
2. **检查一个判断。** 滚动放大地图，圆圈大小保持不变。点浮框底部的词例数，看看哪些原句支持这条解释。拖动圆圈可换一批证据，橘点仍然保留。
3. **找一条反例。** 点灰点，再点「读原文」。这条用例仍然能译作“理性”吗？点击原文里的高亮词即可回到地图。

点左上角单词可换词或查固定短语。右上角「···」支持粘贴英文段落、导入 TXT 或 Markdown。选中新段落中的具体词例后，系统会尝试把它放入已有地图，并保留原有位置。

## 在 DeepSeek Harness 中使用

本项目是 [PhilTrace](https://github.com/cy-7/PhilTrace) 的独立阅读工具。插件和离线版共用一个界面。插件允许读者将自己选定的原句交给 Agent，并把带引用的短评送回原选区。

使用已安装的 DSH CLI 和 Node.js 22.18 或更新版本。在解压后的项目目录运行以下命令，无需安装 npm 运行依赖。

```sh
node start.mjs
```

程序会用临时补丁启动 DSH Web，结束时按 Control-C。进入新会话后可以直接输入下面这段话。

> 请用 philtrace_open 打开 reason，给我本机链接，等我发选区代码。收到代码后调用 philtrace_read，比较样本的用法，指出限制，再用 philtrace_note 将简短中文解释和引用 ID 写回地图。

在返回的链接中点击「··· → 交给 DSH」，核对样本再确认。把代码交给同一会话，保持页面开启。每次最多取 8 例，优先纳入圈内的橘点，并保留不同搭配。批注只在对应选区显示，点击引用可以核对原文。

**隐私**　离线版在页面内存中处理导入文本，刷新后清除。插件仅在确认时把预览的片段、出处、词例 ID、目标词和统计信息送入本机桥接服务。向 Agent 提供代码后，样本可能进入模型上下文和宿主记录。真实模型调用可能计费。

## 结果如何理解

- 内置四部作品的英文正文片段，共有 558 处 reason。按整词匹配，忽略大小写。短语允许跨行。每次命中记录文献版本、行号和 UTF-16 字符区间。
- 建图时从四部作品计算 300 维正点互信息（PPMI）共现向量，结合目标左右各 16 词的语境与方向搭配，构建近邻图。新词例按原空间的近邻近似定位。二维距离只能帮助挑选比较对象。
- 「本地线索」来自句式规则和邻词统计。reason 的规则相对丰富，其他词可能只有邻词与引文。样本稀少、跨领域或译本差异都可能影响判断。
- 当前支持英文纯文本，每个文件不超过 2 MB，每张图最多 5000 例。不能从英译本直接推断希腊原文的概念史。

## 复核与开发

```sh
node build.mjs
node --test engine.test.js plugin.test.js
python3 -B -m unittest test_spans
python3 -B verify_spans.py
```

构建从 `books.json.gz` 离线生成单文件 HTML。浏览器测试另需 Playwright 和 Chrome，运行 `node browser.mjs`。可选的 `verify_spans.py --model` 接受本机 ModernBERT 路径，供研究者独立复核指定词例的子词范围。页面不依赖该模型。

在 Chrome 1366 × 820 下，连续缩放 15 次，镜圈直径保持 246 CSS px，圈内从 35 例缩至 1 例。导入含两处 reason 的段落后，原有 558 个坐标逐一不变。另验证同句切换、证据列表、边缘避让和小屏布局。6 项 Node 与 3 项 Python 测试通过。

Node.js 26.0.0 与 DSH 0.2.0-rc.2 的本机宿主已走通打开地图、读取选区和写回引用。演示使用固定测试批注验证通信，未调用在线模型，未评估模型释义准确率。断开批注连接后仍能阅读本地线索。

## 文本来源

语料取自 [PhilTrace 的固定版本](https://github.com/cy-7/PhilTrace/tree/4389d50653255bdc2a69af5d00b6d3e3be05e1b0/corpus)。文件位置均按本项目快照计算，保留 CRLF 以复现每一处命中的字符偏移。

| 作品 | 版本线索 | 收录行号 |
| --- | --- | --- |
| Aristotle, *Politics* | William Ellis 英译，Dent 重印本 | 851–16209 |
| Aristotle, *Nicomachean Ethics* | J. A. Smith 作序的英译本 | 1522–17690 |
| David Hume, *An Enquiry Concerning Human Understanding* | Selby-Bigge 编，1902 | 49–9624 |
| John Stuart Mill, *On Liberty* | Walter Scott Publishing，Courtney 作序 | 777–末尾 |
