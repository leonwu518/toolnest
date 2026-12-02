/**
 * 免费软件目录数据（唯一真相源）
 *
 * 新增一款软件 = 在 SOFTWARE 数组里加一条，详情页、目录卡片、分类页、sitemap
 * 全部自动生成，不需要改任何页面文件。
 *
 * 字段约定：
 *   slug         URL 段，同时用于 /software/<slug>/
 *   category     必须是 SOFTWARE_CATEGORIES 里的 id
 *   os           筛选用的系统标记：windows / macos / linux / android / ios
 *   platforms    展示用的系统名称
 *   free         是否免费使用（false 表示有付费档，不写"免费"标签）
 *   openSource   是否开源
 *   license      以官网声明为准，拿不准就写 null → 页面显示"待核实"
 *   official     官方网站
 *   download     官方下载页（不指向任何第三方镜像）
 *   verifiedAt   最后一次对着官网核实信息的日期；未核实写 null
 *   logo         自绘字母标，不使用第三方软件 Logo（版权考虑）
 *   tagline / summary / features / seoTitle / seoDesc   中英双语，内容原创
 */

export const SOFTWARE_CATEGORIES = [
  { id: 'office', icon: 'file-text', accent: 'blue', order: 1 },
  { id: 'image-video', icon: 'image', accent: 'violet', order: 2 },
  { id: 'developer', icon: 'code', accent: 'cyan', order: 3 },
  { id: 'education', icon: 'graduation-cap', accent: 'amber', order: 4 },
  { id: 'ai', icon: 'sparkles', accent: 'indigo', order: 5 },
  { id: 'windows', icon: 'monitor', accent: 'orange', order: 6 },
];

export const SOFTWARE = [
  {
    slug: '7-zip',
    name: '7-Zip',
    vendor: 'Igor Pavlov',
    category: 'windows',
    os: ['windows'],
    platforms: ['Windows'],
    free: true,
    openSource: true,
    license: { en: 'GNU LGPL v2.1+ (with unRAR restriction)', zh: 'GNU LGPL v2.1+（含 unRAR 限制条款）' },
    official: 'https://www.7-zip.org/',
    download: 'https://www.7-zip.org/download.html',
    verifiedAt: '2026-12-02',
    logo: {
      mark: '7z', color: '#2563eb',
      src: '/software-logos/7-zip.png',
      source: 'https://www.7-zip.org/',
    },
    tagline: {
      en: 'Small, fast archiver for Windows',
      zh: '轻量、够用的压缩解压工具',
    },
    summary: {
      en: '7-Zip opens and creates 7z, ZIP, TAR, GZ and many other archive formats. Its own 7z format usually produces smaller files than ZIP for the same content, and the installer is only a few megabytes. The interface is plain and stays out of the way, which is why it is often the first utility installed on a fresh Windows machine.',
      zh: '7-Zip 能打开并创建 7z、ZIP、TAR、GZ 等常见压缩格式。自有的 7z 格式在同样内容下通常比 ZIP 更小，安装包只有几 MB。界面朴素、不打扰人，很多人装完系统第一件事就是把它装上。',
    },
    features: {
      en: [
        'Extracts 7z, ZIP, RAR, TAR, GZ and ISO archives',
        'Creates 7z files with AES-256 encryption',
        'Right-click integration: compress or extract without opening the app',
        'Command-line 7z.exe for batch scripts and scheduled jobs',
      ],
      zh: [
        '解压 7z、ZIP、RAR、TAR、GZ、ISO 等格式',
        '创建 7z 压缩包，支持 AES-256 加密',
        '右键菜单直接压缩 / 解压，不必打开主界面',
        '自带命令行 7z.exe，可写进批处理与定时任务',
      ],
    },
    seoTitle: {
      en: '7-Zip — Free 7z & ZIP Archiver for Windows | ToolWild',
      zh: '7-Zip 免费解压工具：支持 7z/ZIP/RAR | ToolWild',
    },
    seoDesc: {
      en: '7-Zip opens and creates 7z, ZIP, RAR and TAR archives on Windows. Free, open source, with AES-256 encryption and a tiny installer.',
      zh: '7-Zip 免费解压与压缩 7z、ZIP、RAR 等格式，支持 AES-256 加密，安装包仅几 MB，开源可商用。',
    },
  },
  {
    slug: 'sharex',
    name: 'ShareX',
    vendor: 'ShareX Team',
    category: 'windows',
    os: ['windows'],
    platforms: ['Windows'],
    free: true,
    openSource: true,
    license: { en: 'GNU GPL v3.0', zh: 'GNU GPL v3.0' },
    official: 'https://getsharex.com/',
    download: 'https://getsharex.com/#download',
    verifiedAt: '2026-12-02',
    logo: {
      mark: 'SX', color: '#7c3aed',
      src: '/software-logos/sharex.png',
      source: 'https://getsharex.com/',
    },
    tagline: {
      en: 'Screenshot and screen recording, automated',
      zh: '截图、录屏、自动上传一条龙',
    },
    summary: {
      en: 'ShareX does more than a screenshot button: region capture, scrolling windows, GIF export, screen recording, then upload to your own host with a single hotkey. The real strength is the workflow — what happens after the capture, where it goes and how it is named are all configurable, so repetitive sharing becomes one key press.',
      zh: 'ShareX 不只是截图工具：区域截图、滚动窗口、GIF 导出、录屏，按下快捷键后还能自动上传到你指定的图床。它的强项是工作流可编排——截完图做什么、存到哪、按什么规则命名，都能自己定，重复的分享动作可以压缩成一次按键。',
    },
    features: {
      en: [
        'Region, window, scrolling-window and full-screen capture',
        'Screen recording to MP4 or animated GIF',
        'OCR to pull text out of a captured image',
        'Custom upload destinations and configurable hotkey workflows',
      ],
      zh: [
        '区域、窗口、滚动窗口、全屏四种截图方式',
        '录屏导出 MP4 或 GIF 动图',
        '截图 OCR 识别文字',
        '自定义上传目标与快捷键工作流',
      ],
    },
    seoTitle: {
      en: 'ShareX — Free Screen Capture & Recorder | ToolWild',
      zh: 'ShareX 免费截图录屏工具 | ToolWild',
    },
    seoDesc: {
      en: 'ShareX captures regions, scrolling windows and screen video on Windows, then uploads wherever you want. Free and open source.',
      zh: 'ShareX 免费截图与录屏工具，支持滚动截图、GIF、OCR，截完可自动上传到指定图床。',
    },
  },
  {
    slug: 'everything',
    name: 'Everything',
    vendor: 'voidtools',
    category: 'windows',
    os: ['windows'],
    platforms: ['Windows'],
    free: true,
    openSource: false,
    license: { en: 'MIT terms in the official License.txt (source code not published)', zh: '官方 License.txt 为 MIT 条款（源码未公开）' },
    official: 'https://www.voidtools.com/',
    download: 'https://www.voidtools.com/downloads/',
    verifiedAt: '2026-12-02',
    logo: {
      mark: 'Ev', color: '#0ea5e9',
      note: '官网只提供 32×32 的 favicon，放大后发虚，故用字母标',
    },
    tagline: {
      en: 'Search your whole drive as you type',
      zh: '输入即出结果的全盘文件搜索',
    },
    summary: {
      en: 'Everything indexes file names on NTFS drives once, then answers queries almost instantly: type a few letters and hundreds of thousands of entries filter in real time. It searches names and paths rather than file contents, and that is precisely why it stays fast. Useful when you remember part of a filename but not where it lives.',
      zh: 'Everything 只索引 NTFS 磁盘上的文件名，建好索引后搜索几乎是即时的：敲几个字母，几十万个条目就跟着实时筛选。它搜的是文件名和路径，不读文件内容，这正是它快的原因。当你只记得文件名的一部分、想不起放在哪时，它比系统自带搜索省事得多。',
    },
    features: {
      en: [
        'Instant search across local NTFS drives',
        'Wildcards, regular expressions and Boolean operators',
        'Live results with on-the-fly sorting and filtering',
        'Lightweight HTTP or FTP server to share a file list',
      ],
      zh: [
        '本地 NTFS 磁盘上的即时搜索',
        '通配符、正则表达式与布尔运算',
        '边输入边出结果，可即时排序与筛选',
        '内置简易 HTTP / FTP 服务，可共享文件列表',
      ],
    },
    seoTitle: {
      en: 'Everything — Instant File Search for Windows | ToolWild',
      zh: 'Everything 文件名秒搜工具 | ToolWild',
    },
    seoDesc: {
      en: 'Everything indexes NTFS file names so results appear as you type. Free for Windows, small installer, no background scanning of file contents.',
      zh: 'Everything 只索引文件名，输入即出结果，几秒搜完整块硬盘。免费 Windows 工具，安装包约 2 MB。',
    },
  },
  {
    slug: 'libreoffice',
    name: 'LibreOffice',
    vendor: 'The Document Foundation',
    category: 'office',
    os: ['windows', 'macos', 'linux'],
    platforms: ['Windows', 'macOS', 'Linux'],
    free: true,
    openSource: true,
    license: { en: 'Mozilla Public License v2.0', zh: 'Mozilla Public License v2.0' },
    official: 'https://www.libreoffice.org/',
    download: 'https://www.libreoffice.org/download/download-libreoffice/',
    verifiedAt: '2026-12-02',
    logo: {
      mark: 'LO', color: '#16a34a',
      note: 'TDF 商标政策：带 The Document Foundation 字样的图形标保留给 TDF 自用',
    },
    tagline: {
      en: 'Full office suite, no subscription',
      zh: '不需要订阅的完整办公套件',
    },
    summary: {
      en: 'LibreOffice is a complete office suite maintained by The Document Foundation: Writer for documents, Calc for spreadsheets, Impress for slides, plus Draw, Base and Math. It reads and writes Microsoft Office formats, exports PDF directly, and runs on Windows, macOS and Linux without an account or subscription.',
      zh: 'LibreOffice 是由文档基金会维护的完整办公套件：Writer 写文档、Calc 做表格、Impress 做演示，另有 Draw、Base、Math。它能读写 Microsoft Office 格式、直接导出 PDF，Windows、macOS、Linux 都能装，不需要账号也不需要订阅。',
    },
    features: {
      en: [
        'Writer, Calc, Impress, Draw, Base and Math in one installer',
        'Opens and saves DOCX, XLSX, PPTX and ODF files',
        'Exports PDF with bookmarks and form fields',
        'Extensions and templates from the official repository',
      ],
      zh: [
        '一个安装包内含文字、表格、演示、绘图、数据库、公式',
        '可打开并保存 DOCX、XLSX、PPTX 与 ODF 文件',
        '导出 PDF，保留书签与表单域',
        '官方扩展与模板库可直接安装',
      ],
    },
    seoTitle: {
      en: 'LibreOffice — Free Office Suite | ToolWild',
      zh: 'LibreOffice 免费办公套件 | ToolWild',
    },
    seoDesc: {
      en: 'LibreOffice is a free office suite with Writer, Calc and Impress. Opens DOCX, XLSX and PPTX, exports PDF, runs on Windows, macOS and Linux.',
      zh: 'LibreOffice 免费开源办公套件，含文字、表格、演示，兼容 DOCX/XLSX/PPTX，可导出 PDF。',
    },
  },
  {
    slug: 'gimp',
    name: 'GIMP',
    vendor: 'The GIMP Team',
    category: 'image-video',
    os: ['windows', 'macos', 'linux'],
    platforms: ['Windows', 'macOS', 'Linux'],
    free: true,
    openSource: true,
    license: { en: 'GNU GPL v3.0+', zh: 'GNU GPL v3.0+' },
    official: 'https://www.gimp.org/',
    download: 'https://www.gimp.org/downloads/',
    verifiedAt: '2026-12-02',
    logo: {
      mark: 'Gi', color: '#f59e0b',
      src: '/software-logos/gimp.png',
      source: 'https://www.gimp.org/',
    },
    tagline: {
      en: 'Photo editing with layers and masks',
      zh: '图层与蒙版俱全的图像编辑',
    },
    summary: {
      en: 'GIMP is a raster image editor for photo retouching, compositing and graphic work. Layers, masks, channels and curves are all there, along with a scripting interface and a large plugin ecosystem. It is the usual free answer when someone needs Photoshop-style editing without a licence fee.',
      zh: 'GIMP 是位图编辑软件，用来修图、合成和处理平面素材。图层、蒙版、通道、曲线这些专业功能齐全，还支持脚本与大量插件。需要 Photoshop 式编辑但不想买授权时，它通常是第一个被推荐的替代品。',
    },
    features: {
      en: [
        'Layer, mask and channel based editing',
        'Curves, levels and colour tools for retouching',
        'Script-Fu and Python scripting for batch processing',
        'Optional CMYK workflows and PSD import/export',
      ],
      zh: [
        '基于图层、蒙版与通道的编辑方式',
        '曲线、色阶等修图工具齐全',
        'Script-Fu 与 Python 脚本，可做批量处理',
        '可选 CMYK 流程，支持 PSD 导入导出',
      ],
    },
    seoTitle: {
      en: 'GIMP — Free Image Editor & Photo Retouching | ToolWild',
      zh: 'GIMP 免费图像编辑软件 | ToolWild',
    },
    seoDesc: {
      en: 'GIMP is a free image editor with layers, masks, curves and scripting. Use it for photo retouching and compositing on Windows, macOS or Linux.',
      zh: 'GIMP 免费开源图像编辑器，支持图层、蒙版、曲线与脚本，可替代 Photoshop 做修图与合成。',
    },
  },
  {
    slug: 'obs-studio',
    name: 'OBS Studio',
    vendor: 'OBS Project',
    category: 'image-video',
    os: ['windows', 'macos', 'linux'],
    platforms: ['Windows', 'macOS', 'Linux'],
    free: true,
    openSource: true,
    license: { en: 'GNU GPL v2.0', zh: 'GNU GPL v2.0' },
    official: 'https://obsproject.com/',
    download: 'https://obsproject.com/download',
    verifiedAt: '2026-12-02',
    logo: {
      mark: 'OB', color: '#0f172a',
      src: '/software-logos/obs-studio.png',
      source: 'https://obsproject.com/',
    },
    tagline: {
      en: 'Record and stream with scenes and filters',
      zh: '场景与滤镜俱全的录屏直播',
    },
    summary: {
      en: 'OBS Studio records the screen and streams live, with scenes, sources and filters you can switch mid-recording. Window capture, game capture, camera and microphone mixing are built in. It is the standard tool for tutorials, gameplay capture and live shows — free, no watermark, no time limit.',
      zh: 'OBS Studio 用来录屏和直播：场景、来源、滤镜都能在录制过程中随时切换，窗口捕获、游戏捕获、摄像头与麦克风混音都是内置的。教程录制、游戏画面、直播推流基本都靠它，免费、无水印、不限时长。',
    },
    features: {
      en: [
        'Unlimited scenes, sources and audio tracks',
        'Window, game, display and camera capture',
        'Live streaming to RTMP services such as YouTube and Twitch',
        'Recording to MP4 or MKV with hardware encoding',
      ],
      zh: [
        '场景、来源、音轨数量不设上限',
        '窗口、游戏、显示器、摄像头捕获',
        '推流到 YouTube、Twitch 等 RTMP 服务',
        '录制 MP4 / MKV，支持硬件编码',
      ],
    },
    seoTitle: {
      en: 'OBS Studio — Free Screen Recording & Streaming | ToolWild',
      zh: 'OBS Studio 免费录屏直播软件 | ToolWild',
    },
    seoDesc: {
      en: 'OBS Studio records your screen and streams live with scenes, filters and audio mixing. Free, open source, no watermark and no time limit.',
      zh: 'OBS Studio 免费录屏与直播软件，支持场景切换、多路音频、硬件编码，无水印不限时长。',
    },
  },
  {
    slug: 'vlc-media-player',
    name: 'VLC Media Player',
    vendor: 'VideoLAN',
    category: 'image-video',
    os: ['windows', 'macos', 'linux', 'android', 'ios'],
    platforms: ['Windows', 'macOS', 'Linux', 'Android', 'iOS'],
    free: true,
    openSource: true,
    license: { en: 'GNU GPL v2.0', zh: 'GNU GPL v2.0' },
    official: 'https://www.videolan.org/vlc/',
    download: 'https://www.videolan.org/vlc/',
    verifiedAt: '2026-12-02',
    logo: {
      mark: 'VL', color: '#f97316',
      src: '/software-logos/vlc-media-player.png',
      source: 'https://www.videolan.org/',
    },
    tagline: {
      en: 'Plays nearly every format',
      zh: '几乎什么格式都能播',
    },
    summary: {
      en: 'VLC plays almost any video or audio file without extra codecs, on desktop and mobile alike. It also handles network streams, subtitles, audio track switching and simple format conversion. No account, no ads, and it does not send your playback data anywhere.',
      zh: 'VLC 几乎能播放任何视频和音频文件，不用另外装解码器，桌面和手机都有版本。它还支持网络串流、字幕加载、音轨切换和简单的格式转换。不需要账号、没有广告，也不会把播放记录往上报。',
    },
    features: {
      en: [
        'Plays most formats without external codecs',
        'Network streams over HTTP, RTSP and DLNA',
        'Subtitle sync, audio track and chapter switching',
        'Built-in convert and stream output',
      ],
      zh: [
        '无需额外解码器即可播放绝大多数格式',
        '支持 HTTP、RTSP、DLNA 网络串流',
        '字幕同步、音轨与章节切换',
        '内置转码与串流输出',
      ],
    },
    seoTitle: {
      en: 'VLC — Free Media Player for Every Platform | ToolWild',
      zh: 'VLC 免费全能播放器 | ToolWild',
    },
    seoDesc: {
      en: 'VLC plays almost any video or audio file without extra codecs, including network streams and subtitles. Free and open source on desktop and mobile.',
      zh: 'VLC 免费开源播放器，几乎支持所有音视频格式与网络串流，桌面与手机均可使用。',
    },
  },
  {
    slug: 'audacity',
    name: 'Audacity',
    vendor: 'Audacity Team',
    category: 'image-video',
    os: ['windows', 'macos', 'linux'],
    platforms: ['Windows', 'macOS', 'Linux'],
    free: true,
    openSource: true,
    license: { en: 'GNU GPL v2.0 (some components GPL v3.0)', zh: 'GNU GPL v2.0（部分组件 GPL v3.0）' },
    official: 'https://www.audacityteam.org/',
    download: 'https://www.audacityteam.org/download/',
    verifiedAt: '2026-12-02',
    logo: {
      mark: 'Au', color: '#dc2626',
      src: '/software-logos/audacity.svg',
      source: 'https://github.com/audacity/audacity/tree/master/brand',
    },
    tagline: {
      en: 'Multi-track audio recording and cleanup',
      zh: '多轨录音与音频修整',
    },
    summary: {
      en: 'Audacity records and edits audio on Windows, macOS and Linux: multi-track editing, noise reduction, equalisation and export to MP3, WAV or FLAC. For cleaning up a voice recording, cutting a podcast or trimming a sound clip, it is usually faster than a full digital audio workstation.',
      zh: 'Audacity 用来录音和剪辑音频：多轨编辑、降噪、均衡、淡入淡出都支持，可导出 MP3、WAV、FLAC，Windows、macOS、Linux 通用。整理一段人声录音、剪一集播客或裁一小段音效，它通常比完整的数字音频工作站更快。',
    },
    features: {
      en: [
        'Multi-track recording and editing',
        'Noise reduction, equalisation and normalisation',
        'Spectrogram view for detailed edits',
        'Export to MP3, WAV, FLAC and OGG',
      ],
      zh: [
        '多轨录音与编辑',
        '降噪、均衡、响度归一化',
        '频谱视图，便于精细处理',
        '导出 MP3、WAV、FLAC、OGG',
      ],
    },
    seoTitle: {
      en: 'Audacity — Free Audio Recorder & Editor | ToolWild',
      zh: 'Audacity 免费音频剪辑软件 | ToolWild',
    },
    seoDesc: {
      en: 'Audacity records and edits audio in multiple tracks with noise reduction and EQ. Free, open source, exports MP3, WAV and FLAC.',
      zh: 'Audacity 免费开源音频录制与剪辑软件，支持多轨、降噪、均衡，可导出 MP3/WAV/FLAC。',
    },
  },
];

/** 只保留真的有软件的软件分类：空分类不生成页面、不进 sitemap */
export const activeSoftwareCategories = SOFTWARE_CATEGORIES.filter((c) =>
  SOFTWARE.some((s) => s.category === c.id)
);

export const softwareBySlug = Object.fromEntries(SOFTWARE.map((s) => [s.slug, s]));
export const softwareCategoryById = Object.fromEntries(SOFTWARE_CATEGORIES.map((c) => [c.id, c]));

/** 同分类的其他软件，不足时用其他分类补足，保证详情页至少有 3 条内链 */
export function relatedSoftware(slug, limit = 4) {
  const self = softwareBySlug[slug];
  if (!self) return [];
  const same = SOFTWARE.filter((s) => s.slug !== slug && s.category === self.category);
  const rest = SOFTWARE.filter((s) => s.slug !== slug && s.category !== self.category);
  return [...same, ...rest].slice(0, limit);
}
