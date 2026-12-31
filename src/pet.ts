const canvas = document.querySelector('canvas')!
const ctx = canvas.getContext('2d')!
const bubble = document.getElementById('bubble')!
const api = window.pet
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b))
const random = (a: number, b: number) => a + Math.random() * (b - a)
const wave = (t: number, ms: number) => Math.sin((t * 2 * Math.PI) / ms)
const pick = (lines: string[]) =>
  lines[Math.floor(Math.random() * lines.length)]

type HaloMotif =
  | 'thorns'
  | 'lace'
  | 'cloud'
  | 'constellation'
  | 'moonstar'
  | 'bubble'
  | 'snowflake'
  | 'tech'

interface OutfitTheme {
  hasParasol: boolean
  halo: {
    primary: string
    secondary: string
    glow: string
    accent: string
    flash: string
    motif: HaloMotif
    sparkle: string
    shard: string
    petal: string
  }
  dress: string[]
  land?: string[]
  dialogues?: Partial<Record<Dialogue, string[]>>
  touch?: Partial<Record<string, string[]>>
}

const OUTFIT_THEMES: Record<string, OutfitTheme> = {
  dawnshade_default: {
    hasParasol: true,
    halo: {
      primary: '#a78bfa',
      secondary: '#f4e4c1',
      glow: '#af72ff',
      accent: '#debcff',
      flash: '#dab1ff',
      motif: 'thorns',
      sparkle: '✦',
      shard: '♦',
      petal: '#ffffff',
    },
    dress: [
      '换回曜影礼服啦，荆棘华盖也随时为你待命哦。',
      '熟悉的暗影与紫晶微光……今天也由我来守护你吧。',
    ],
  },
  bridal_gown: {
    hasParasol: true,
    halo: {
      primary: '#fff7e8',
      secondary: '#f6d38b',
      glow: '#ffd89b',
      accent: '#ffc2d4',
      flash: '#fff0d6',
      motif: 'lace',
      sparkle: '❀',
      shard: '✧',
      petal: '#fff5f8',
    },
    dress: [
      '换上这套纯白婚纱……你觉得合身吗？',
      '头纱和蕾丝洋伞都整理好啦，今天只属于我们哦。',
    ],
    dialogues: {
      pet_happy: [
        '被这样轻轻摸着，好像听见礼堂的钟声了呢。',
        '白玫瑰和蕾丝都在微微发光，因为你在身旁呀。',
      ],
      drag_start: [
        '呀——！小心别踩到长长的拖尾婚纱啦！',
        '提起来的时候轻一点，头纱要被风吹歪咯。',
      ],
      fall_glide: [
        '撑着蕾丝洋伞慢慢落下，裙摆像云朵一样轻盈呢。',
        '握紧伞柄——稳稳降落到你身边啦。',
      ],
      skill_canopy: [
        '蕾丝华盖展开！这一刻的花瓣雨，只为你而落。',
        '纯白誓约的结界张开了，我会一直守在你身旁。',
      ],
      sleep: [
        '唔……靠着蕾丝伞小憩一会儿，别把头纱弄皱哦……',
        'Zzz……梦里也是漫天白玫瑰呢……',
      ],
    },
    touch: {
      face: [
        '唔……别一直戳我的脸颊啦，画好的新娘妆要花了……',
        '再戳的话，我可要把头纱放下来遮住脸咯。',
      ],
      head: [
        '轻轻摸头没关系，小心别把头纱和白花冠揉歪了哦。',
        '嗯……被你这样温柔抚摸，感觉好幸福呀。',
      ],
      chest: [
        '呀……！婚纱领口的蕾丝很娇贵的，不可以乱碰啦！',
        '喂，那里是胸前的白玫瑰胸针啦……',
      ],
      belly: [
        '唔哈哈……婚纱收腰本来就紧，别挠我痒痒啦！',
        '再闹的话，拖尾裙摆要缠到一起咯。',
      ],
      legs: ['裙摆下面藏着蕾丝袜呢，视线请往上看哦～'],
      feet: ['哇！白色小高跟会站不稳的，别戳脚尖啦！'],
      parasol: [
        '这把纯白蕾丝洋伞很精致吧？想一起躲进来吗？',
        '伞沿垂落的珍珠流苏，好像也在为你轻晃呢。',
      ],
    },
  },
  gothic_qipao: {
    hasParasol: true,
    halo: {
      primary: '#ff4d4f',
      secondary: '#ffd666',
      glow: '#ff7875',
      accent: '#fff1b8',
      flash: '#ff9c6e',
      motif: 'cloud',
      sparkle: '❖',
      shard: '✦',
      petal: '#ffd6e7',
    },
    dress: [
      '这身红金旗袍剪裁很合身呢，是不是多了几分古典韵味？',
      '金丝盘扣系好啦，今天陪你一起探韶华吧。',
    ],
    dialogues: {
      pet_happy: [
        '呵呵，这一身红金衬得气色很好吧？',
        '有你在旁，寻常日子也像佳节一样热闹呢。',
      ],
      drag_start: [
        '哎呀！旗袍开衩可经不起这么晃荡呀！',
        '轻点儿提嘛，发间的金步摇都在叮当作响啦。',
      ],
      fall_glide: [
        '执伞凌波微步，轻轻巧巧就落地啦。',
        '红伞乘风而下，衣袂飘飘的感觉真不错呢。',
      ],
      skill_canopy: [
        '红金华盖旋开，流光溢彩——愿诸事顺遂，平安喜乐！',
        '伞面金纹亮起来了，为你挡下一切烦扰。',
      ],
      sleep: [
        '倚着朱红伞柄打个盹……恍若春日游园呢……',
        'Zzz……梅香袅袅……',
      ],
    },
    touch: {
      face: [
        '唔……别乱戳脸颊呀，胭脂要被蹭掉啦。',
        '再调皮，我可要用红伞遮住不让你看咯。',
      ],
      head: [
        '轻轻摸头就好，小心碰到发间的金饰和发簪哦。',
        '呵呵，发丝都被你摸顺啦。',
      ],
      chest: [
        '呀……！金丝盘扣可不能随便乱解哦！',
        '再这么调皮，红金华盖可要转起来教训你咯。',
      ],
      belly: [
        '唔哈哈……旗袍腰身很贴身的，别戳那里啦！',
        '好痒呀，别闹啦～',
      ],
      legs: ['旗袍开衩可不是给你乱戳的呀，视线移开一点啦！'],
      feet: ['哎呀！绣花高跟踩不稳啦，小心我轻踩你的鼠标哦。'],
      parasol: [
        '这把红金洋伞绘着祥云纹，为你遮风挡雨正合适呢。',
        '伞骨上的金穗一晃一晃的，好看吗？',
      ],
    },
  },
  starlight_dress: {
    hasParasol: true,
    halo: {
      primary: '#9e8cff',
      secondary: '#ffe49e',
      glow: '#7c6bff',
      accent: '#9cf0ff',
      flash: '#c8b8ff',
      motif: 'constellation',
      sparkle: '★',
      shard: '✧',
      petal: '#e6f4ff',
    },
    dress: [
      '换上星光礼服啦，裙摆里的星河是不是很耀眼？',
      '以紫曜星为誓，今晚的星光都为你点亮。',
    ],
    dialogues: {
      pet_happy: [
        '嗯……感觉连指尖都沾上了星星的微光。',
        '只要抬头就能看见紫曜星，就像我一直在你身边一样。',
      ],
      drag_start: [
        '呀——星光裙摆要飘起来啦！',
        '慢一点呀，小心把裙子上的星尘抖落了。',
      ],
      fall_glide: [
        '乘着星光洋伞缓缓滑落，就像穿过银河一样呢。',
        '星尘托着裙摆，稳稳降落啦。',
      ],
      skill_canopy: [
        '星穹华盖展开！让漫天星轨为你编织静谧的结界吧。',
        '紫曜星的光芒正在汇聚，愿星辰指引你的前路。',
      ],
      sleep: [
        '在星光伞下数星星……一闪一闪的……',
        'Zzz……今晚的银河真温柔……',
      ],
    },
    touch: {
      face: ['唔……别戳啦，脸上好像沾到亮晶晶的星粉了呢。'],
      head: ['轻轻摸头的话，发间的星光发饰会闪闪发亮哦。'],
      chest: ['呀！胸前的星芒胸针很亮吧，但不能随便戳呀！'],
      belly: ['好痒呀……再戳的话，裙摆里的星星要散开咯！'],
      parasol: [
        '星光洋伞下藏着一小片夜空，要一起看星星吗？',
        '紫曜星的微光在伞面流转，它在回应你呢。',
      ],
    },
  },
  cozy_pajamas: {
    hasParasol: false,
    halo: {
      primary: '#d8b4fe',
      secondary: '#fde68a',
      glow: '#c084fc',
      accent: '#fbcfe8',
      flash: '#f3e8ff',
      motif: 'moonstar',
      sparkle: '☾',
      shard: '✦',
      petal: '#fef3c7',
    },
    dress: [
      '换上软乎乎的针织睡衣啦，整个人都放松下来了呢。',
      '兔耳拖鞋踩起来好软呀，今天就在家舒舒服服地宅着吧。',
    ],
    land: [
      '啪嗒——穿着兔耳拖鞋软软地落地啦！',
      '安全着陆！软绵绵的针织外套缓冲得刚刚好～',
    ],
    dialogues: {
      greeting_morning: [
        '早安……唔，让我再赖五分钟床就起来陪你哦。',
        '早上好呀，今天也是慵懒惬意的一天呢。',
      ],
      pet_happy: [
        '呼呼……穿着睡衣被摸头，简直要原地睡着啦。',
        '好暖和呀，比刚晒过的被子还舒服呢。',
      ],
      drag_start: [
        '唔嗯……别提着针织睡衣的后领啦，会拉长的！',
        '困乎乎的怎么突然起飞了呀……轻一点哦。',
      ],
      fall_glide: [
        '呜哇——没带伞，直接软乎乎跳下来咯！',
        '哎呀，睡衣松松软软的，跳下来也不怕摔着！',
      ],
      skill_canopy: [
        '晚安星月光环点亮～把疲惫和烦恼统统隔在外面吧！',
        '软绵绵的梦境结界展开啦，现在可以安心放空一会儿哦。',
      ],
      sleep: [
        '穿着睡衣就该光明正大地打瞌睡嘛……呼……',
        'Zzz……今天也要睡个好觉……',
      ],
    },
    touch: {
      face: [
        '唔……脸颊刚睡醒软绵绵的，别一直捏啦……',
        '再戳的话，我要把脸埋进针织衣领里咯。',
      ],
      head: [
        '嗯……发带戴得好好的，多摸一会儿也没关系哦。',
        '好舒服呀，感觉眼皮都变重了呢。',
      ],
      hand_right: [
        '想牵手吗？我的手躲在针织袖口里暖暖的，借你捂捂吧。',
        '拉勾哦，今天忙完要早点休息。',
      ],
      hand_left: [
        '嗯，牵好了——宅在桌面陪你也一样开心。',
        '袖子长长的，牵起来是不是很软？',
      ],
      chest: [
        '呀……！睡衣扣子松松的，不可以随便乱戳啦！',
        '别闹呀，再戳我可要拿枕头丢你咯！',
      ],
      belly: [
        '唔哈哈……睡衣薄薄的，戳肚子超级痒的啦！',
        '哈哈别挠啦，我要笑得站不稳了！',
      ],
      legs: ['居家睡裙短短的，不许乱盯着腿戳啦！'],
      feet: [
        '哇！兔耳拖鞋要被你戳掉啦！',
        '脚心好痒呀，小心我用软拖鞋轻踢鼠标哦。',
      ],
      parasol: ['今天在家穿睡衣休息，没带伞出来哦～'],
    },
  },
  summer_swimsuit: {
    hasParasol: false,
    halo: {
      primary: '#38bdf8',
      secondary: '#fde047',
      glow: '#22d3ee',
      accent: '#e0f2fe',
      flash: '#bae6fd',
      motif: 'bubble',
      sparkle: '○',
      shard: '✦',
      petal: '#e0f7ff',
    },
    dress: [
      '换上夏日泳装和草帽啦，是不是瞬间闻到海风的味道了？',
      '清爽又凉快！一起去海边踩踩浪花吧～',
    ],
    land: [
      '踏踏——轻巧落地！像踩在软软的沙滩上一样！',
      '稳稳站住啦，草帽也没有被海风吹跑哦～',
    ],
    dialogues: {
      greeting_morning: [
        '早安！今天的阳光很明媚，一起元气满满地出发吧。',
        '早上好呀，要不要来一杯冰镇汽水提提神？',
      ],
      pet_happy: [
        '呵呵，夏天的阳光配上凉爽的海风，心情超棒！',
        '防晒涂好啦，你想先去吃冰淇淋还是看海呢？',
      ],
      drag_start: [
        '呀——！按住草帽，别让它被风吹飞啦！',
        '防晒罩衫都要鼓成小帆船了，轻点儿晃呀！',
      ],
      fall_glide: [
        '呀呼——像跳水一样轻盈地落下去咯！',
        '扶好草帽——海风吹得罩衫飘起来啦！',
      ],
      skill_canopy: [
        '清凉海风环流启动！把夏日的燥热统统吹散吧！',
        '阳光与浪花的光环亮起来啦，感觉瞬间降温了呢！',
      ],
      sleep: [
        '海风吹得人暖洋洋的……在沙滩椅上小睡一会儿吧……',
        'Zzz……好像听见海浪拍打的声音……',
      ],
    },
    touch: {
      face: [
        '唔……脸上刚涂了防晒，别一直戳呀！',
        '再戳的话，我就要把草帽压低遮住脸咯。',
      ],
      head: [
        '小心别把遮阳草帽压扁了哦，呵呵。',
        '草帽上的小紫花很好看吧？',
      ],
      hand_right: [
        '牵好手，我们一起去海边踩水吧！',
        '指尖凉凉的，刚好解暑呢。',
      ],
      hand_left: [
        '嗯，拉住啦——夏天就要一起去玩水嘛。',
        '你的手很暖和呢，像夏天的阳光一样。',
      ],
      chest: [
        '呀……！现在穿着泳装呢，那里绝对不可以乱碰啦！',
        '喂！再这么调皮，我要泼你一身海水咯！',
      ],
      belly: [
        '唔哈哈……穿着泳装被戳肚子也太痒了吧！',
        '别闹啦，防晒罩衫要滑下来咯！',
      ],
      legs: ['夏天穿得清凉，视线请礼貌一点往上移哦～'],
      feet: ['哇！凉鞋里好像进沙子一样痒，别戳脚尖啦！'],
      parasol: ['今天戴了遮阳草帽，就没拿伞出来玩啦～'],
    },
  },
  winter_redwhite: {
    hasParasol: false,
    halo: {
      primary: '#ff5c72',
      secondary: '#fff5f5',
      glow: '#fb7185',
      accent: '#fde68a',
      flash: '#ffe4e6',
      motif: 'snowflake',
      sparkle: '❄',
      shard: '✦',
      petal: '#ffffff',
    },
    dress: [
      '换上红白冬装啦，毛绒滚边暖呼呼的呢！',
      '像冬夜里的温暖小精灵一样，陪你驱散寒意吧。',
    ],
    land: [
      '噔——稳稳落地！裙摆上的毛绒滚边都跟着晃了一下呢～',
      '安全着陆！冬靴踩得稳稳的，完全不滑哦。',
    ],
    dialogues: {
      greeting_morning: [
        '早安！天气凉了，记得多穿一件再出门哦。',
        '早上好呀，要不要先来一杯热乎乎的牛奶？',
      ],
      pet_happy: [
        '嗯……你的手好暖，比热可可还让人开心呢。',
        '红白色的冬装在雪夜里最显眼啦，一眼就能找到我吧？',
      ],
      drag_start: [
        '呀——！红丝带和毛绒披肩要晃散啦！',
        '别把我像圣诞礼物一样拎着晃呀，会头晕的！',
      ],
      fall_glide: [
        '哇呀——像小雪花一样轻飘飘跳下来咯！',
        '冬装裙摆蓬蓬的，直接落下去也没关系！',
      ],
      skill_canopy: [
        '暖冬雪晶光环绽放！在飘雪的夜里为你点亮暖光。',
        '红金雪花环绕着你——愿这个冬天温暖又顺心！',
      ],
      sleep: [
        '壁炉边暖烘烘的……裹紧冬装打个小盹……',
        'Zzz……梦里有热可可和姜饼的香气……',
      ],
    },
    touch: {
      face: [
        '唔……冬天的风把脸吹得凉凉的，你的手好暖呀。',
        '别一直戳啦，脸颊都被你戳红了……',
      ],
      head: [
        '红白发箍上的小铃铛响起来啦，叮铃叮铃的～',
        '嗯，被摸头的时候浑身都暖和起来了。',
      ],
      hand_right: [
        '手冷吗？快牵起来一起暖暖手吧！',
        '嗯，握紧了，冬夜里就不怕冷啦。',
      ],
      hand_left: [
        '拉勾哦，天冷也要按时吃饭休息。',
        '你的手心好暖，不想松开了呢。',
      ],
      chest: [
        '呀……！那是胸前的毛绒领结，别乱戳啦！',
        '再这么调皮，我要往你衣领里塞小雪球咯！',
      ],
      belly: [
        '唔哈哈……隔着厚冬装也一样怕痒啦！',
        '别挠腰间啦，丝带蝴蝶结要松开了！',
      ],
      legs: ['冬天的过膝袜很保暖的，可不是用来戳着玩的哦！'],
      feet: ['哇！小红鞋踩不稳啦，别戳脚尖呀！'],
      parasol: ['这套冬装轻快保暖，今天没带伞出来哦～'],
    },
  },
  shirli_couture: {
    hasParasol: false,
    halo: {
      primary: '#60a5fa',
      secondary: '#a5f3fc',
      glow: '#38bdf8',
      accent: '#f8fafc',
      flash: '#dbeafe',
      motif: 'tech',
      sparkle: '✧',
      shard: '◇',
      petal: '#e0f2fe',
    },
    dress: [
      '变回莎莉的模样啦！这身白矮星套装还是这么轻便好动。',
      '以前在星岛避难所的日子，好像一下子又清晰起来了呢。',
    ],
    land: [
      '哒——完美落地！运动鞋的弹性果然很棒吧！',
      '稳稳站住啦，以前在星岛经常这样蹦蹦跳跳呢。',
    ],
    dialogues: {
      greeting_morning: [
        '早安！今天也要像在星岛一样元气满满哦！',
        '早上好呀，准备好迎接今天的冒险了吗？',
      ],
      pet_happy: [
        '嘿嘿，还是像这样简简单单待在一起最开心了。',
        '只要你在身边，不管叫我莎莉还是奈美西斯，我都很安心哦。',
      ],
      drag_start: [
        '喂喂，突然把我拎起来干嘛呀！',
        '哈哈，轻点儿呀，蝴蝶结发夹要歪掉啦！',
      ],
      fall_glide: [
        '嘿咻——轻装上阵，直接帅气跳下去！',
        '不用撑伞，看我一个漂亮的落地！',
      ],
      skill_canopy: [
        '白矮星力场展开！科技与微光都会守护在你身边。',
        '全息光环校准完成——不管是冒险还是工作，我都陪着你！',
      ],
      sleep: [
        '跑来跑去有点累了，稍微闭眼充会儿电……',
        'Zzz……星岛的晚风真舒服……',
      ],
    },
    touch: {
      face: [
        '唔，别捏我的脸啦，又不是小孩子了！',
        '嘿嘿，脸上沾到什么东西了吗？',
      ],
      head: [
        '小心别把蓝色蝴蝶结摸歪了哦，呵呵。',
        '嗯……被摸头还是会觉得很安心呀。',
      ],
      hand_right: [
        '击个掌还是牵手？都可以哦！',
        '牵好啦，一起出发吧！',
      ],
      hand_left: [
        '拉勾！今天也要顺顺利利的！',
        '嗯，我会一直跟在你身旁的。',
      ],
      chest: [
        '呀……！别乱戳短外套的领口啦！',
        '喂！小心我启动白矮星力场弹开你哦！',
      ],
      belly: [
        '哈哈哈哈好痒！快停手啦！',
        '别挠腰呀，我最怕痒了！',
      ],
      legs: ['牛仔短裤本来就是方便活动的，别乱戳腿啦！'],
      feet: ['哇！运动鞋带要被你戳松了啦，小心我踩你鼠标！'],
      parasol: ['穿白矮星套装的时候轻装上阵，没带伞出来哦！'],
    },
  },
}

let currentOutfitId = 'dawnshade_default'
function currentTheme(): OutfitTheme {
  return OUTFIT_THEMES[currentOutfitId] ?? OUTFIT_THEMES.dawnshade_default
}

const MASK_SIZE = 128
const images = new Map<string, HTMLImageElement>()
const masks = new Map<string, Uint8ClampedArray>()
const loading = new Map<string, Promise<void>>()
let maskCtx: CanvasRenderingContext2D | undefined
function maskFor(file: string) {
  let data = masks.get(file)
  if (data) return data
  const img = images.get(file)
  if (!img) return undefined
  if (!maskCtx) {
    const layer = document.createElement('canvas')
    layer.width = layer.height = MASK_SIZE
    maskCtx = layer.getContext('2d', { willReadFrequently: true })!
  }
  maskCtx.clearRect(0, 0, MASK_SIZE, MASK_SIZE)
  maskCtx.drawImage(img, 0, 0, MASK_SIZE, MASK_SIZE)
  data = maskCtx.getImageData(0, 0, MASK_SIZE, MASK_SIZE).data
  masks.set(file, data)
  return data
}
function load(file: string) {
  if (images.has(file)) return Promise.resolve()
  let task = loading.get(file)
  if (!task) {
    task = (async () => {
      const img = new Image()
      img.src = file.startsWith('file:') ? file : '../assets/' + file
      await img.decode()
      images.set(file, img)
    })().finally(() => loading.delete(file))
    loading.set(file, task)
  }
  return task
}
let wornFrames: Record<string, string> = {}
let closetCache: Closet | undefined
let nextAutoDress = 0
type ChangeRoomState = {
  target: Outfit
  started: number
  side: -1 | 1
  originX: number
  boothX: number
  swapped: boolean
  rustled: boolean
  revealed: boolean
}
let changing: ChangeRoomState | undefined
let pruneTextures = false
let costumeGeneration = 0,
  flashAt = -1000
function scheduleAutoDress(t: number, initial = false) {
  nextAutoDress =
    t + (initial ? random(18 * 60000, 35 * 60000) : random(45 * 60000, 85 * 60000))
}
function pickNextAutoOutfit(): Outfit | undefined {
  const list = closetCache?.outfits.filter((o) => o.id !== currentOutfitId) ?? []
  if (!list.length) return undefined
  const hour = new Date().getHours()
  if (hour >= 22 || hour < 6) {
    const pj = list.find((o) => o.id === 'cozy_pajamas')
    if (pj && Math.random() < 0.7) return pj
    const nightPool = list.filter((o) =>
      ['cozy_pajamas', 'starlight_dress', 'dawnshade_default'].includes(o.id),
    )
    if (nightPool.length) return nightPool[Math.floor(Math.random() * nightPool.length)]
  } else if (hour >= 6 && hour < 18) {
    const dayPool = list.filter((o) => o.id !== 'cozy_pajamas')
    if (dayPool.length) return dayPool[Math.floor(Math.random() * dayPool.length)]
  }
  return list[Math.floor(Math.random() * list.length)]
}
function startAutoDress() {
  if (changing || press || focusing) return
  const target = pickNextAutoOutfit()
  if (!target) return
  const offset = Math.round(opt.size * 0.72)
  const side: -1 | 1 =
    x + offset + opt.size * 0.56 <= area.x + area.width ? 1 : -1
  const boothX = clamp(
    x + side * offset,
    left() + opt.size * 0.1,
    right() - opt.size * 0.1,
  )
  y = ground()
  changing = {
    target,
    started: performance.now(),
    side,
    originX: x,
    boothX,
    swapped: false,
    rustled: false,
    revealed: false,
  }
  const preload = [
    target.frames['sprites/idle_open.png'],
    target.frames['sprites/happy.png'],
  ].filter(Boolean)
  void Promise.all(preload.map((f) => load(f).catch(() => {})))
  void line(
    target.id === 'cozy_pajamas'
      ? '有点晚了，我去小房间换上舒服的睡衣哦～'
      : pick([
          '我去小房间换身衣服，稍微等我一下哦～',
          '突然想换一套穿搭，我去试衣间一下下～',
          '稍等我几秒，去换件合心情的衣服就出来！',
        ]),
    1800,
  )
}
function abortAutoDress(keepCurrent = false) {
  if (!changing) return
  const c = changing
  changing = undefined
  x = clamp(c.originX, left(), right())
  if (!keepCurrent && !c.swapped) {
    pruneTextures = true
    wornFrames = c.target.frames
    currentOutfitId = c.target.id
    void api.request('dress', { outfit: c.target.id })
  }
}
async function dress(value: Closet, celebrate: boolean) {
  closetCache = value
  const generation = ++costumeGeneration
  const nextOutfit = value.outfits.find((o) => o.id === value.look.outfit)
  const next = nextOutfit?.frames ?? {}
  const firstKey = config ? config.states.idle.frames[0] : 'sprites/idle_open.png'
  const urgent: string[] = []
  if (next[firstKey]) urgent.push(next[firstKey])
  await Promise.all(
    urgent.map(async (file) => {
      if (!images.has(file))
        try {
          await load(file)
        } catch {
          /* default frame stays available */
        }
    }),
  )
  if (generation !== costumeGeneration) return
  pruneTextures = true
  wornFrames = next
  currentOutfitId = value.look.outfit
  const rest = Object.values(next).filter((file) => !images.has(file))
  if (rest.length)
    void Promise.all(rest.map((file) => load(file).catch(() => {})))
  if (celebrate) {
    flashAt = performance.now()
    for (let i = 0; i < 20; i++)
      particles.push({
        t: flashAt + random(0, 280),
        dx: random(-0.55, 0.55),
        dy: random(0.36, 0.96),
        kind: i % 2 ? 'white_petal' : 'violet_sparkle',
      })
    const lines = currentTheme().dress
    void line(
      pick(
        lines?.length
          ? lines
          : [
              '换上这件感觉怎么样？很合身吧。',
              '看，星光也跟着换了颜色。',
              '好啦，今天就这样陪着你吧。',
            ],
      ),
      3200,
    )
  }
}
let config: Manifest, area: Area, opt: Settings
let pose: Pose = 'idle',
  started = 0,
  until = 0,
  lastInteraction = 0,
  nextAI = 0,
  blink = 0
let x = 0,
  y = 0,
  originX = NaN,
  originY = NaN,
  dir = 1,
  fallX = 0,
  vy = 0,
  tilt = 0,
  target = 0,
  landed = -1000
let focusing = false,
  rest = false,
  pendingBreak = false,
  shownUntil = 0
let cursor = { x: -1, y: -1 },
  hit = false,
  strokes = 0,
  previousStroke = 0,
  previousDX = 0
let press:
  | { x: number; y: number; dx: number; dy: number; time: number }
  | undefined
let waking = false,
  clickTimer = 0,
  lastClick = -1000
const particles: { t: number; dx: number; dy: number; kind: string }[] = []
const ground = () =>
  area.y + area.height - opt.size * (1 - config.canvas.anchor.y)
const left = () => area.x + opt.size / 2
const right = () => area.x + area.width - opt.size / 2
function limit() {
  x = clamp(x, left(), right())
  y = clamp(y, area.y + opt.size * config.canvas.anchor.y + 5, ground())
}
function schedule(t: number) {
  nextAI = t + random(12000, 25000)
}
function interact() {
  lastInteraction = performance.now()
  schedule(lastInteraction)
}
let zones: Zone[] = [],
  state: PublicState
const streak = new Streak()
let recentDrags: number[] = []
let selected: Zone | undefined, pressedZone: Zone | undefined
let audio: HTMLAudioElement | undefined,
  sequence = 0,
  ringUntil = 0
const star = document.querySelector<HTMLButtonElement>('#star')!
star.onclick = () => api.panel('chat')
function stopAudio() {
  sequence++
  if (audio) {
    audio.pause()
    URL.revokeObjectURL(audio.src)
    audio = undefined
  }
  bubble.classList.remove('playing')
}
async function line(text: string, ms: number, trigger?: string) {
  stopAudio()
  const id = sequence
  bubble.querySelector('span')!.textContent = text
  shownUntil = performance.now() + ms
  if (!state.voice || !state.volume) return
  if (trigger === undefined) {
    void api.request('stopVoice')
    return
  }
  try {
    const bytes = await api.request('speak', { trigger, text })
    if (!bytes || id !== sequence) return
    const player = (audio = new Audio(
      URL.createObjectURL(
        new Blob([bytes], {
          type: bytes[0] === 82 ? 'audio/wav' : 'audio/mpeg',
        }),
      ),
    ))
    player.volume = state.volume / 100
    player.onended = player.onerror = () => {
      if (id === sequence) stopAudio()
    }
    await player.play()
    if (id === sequence) {
      bubble.classList.add('playing')
      shownUntil = Math.max(
        shownUntil,
        performance.now() + player.duration * 1000,
      )
    }
  } catch {
    if (id === sequence) stopAudio()
  }
}
function say(key: Dialogue, ms = 3600) {
  const custom = currentTheme().dialogues?.[key]
  const pool = custom?.length ? custom : config.dialogues[key]
  void line(pick(pool), ms, key === 'drag_start' ? 'drag' : key)
  if (key === 'focus_break') eventReply('focus_completed', 1)
}
function answer(turn: Turn) {
  if (!press && pose !== 'fall_glide') {
    const action =
      turn.command === 'cast_canopy'
        ? 'skill_canopy'
        : turn.action === 'walk' && (!opt.roam || focusing)
          ? 'idle'
          : turn.action
    change(action, action === 'sleep' ? 0 : 3600, turn.particles)
    if (turn.vfx === 'thorns_ring') ringUntil = performance.now() + 3600
  }
  void line(turn.reply, Math.max(4800, turn.reply.length * 135), '')
}
async function eventReply(id: string, count: number) {
  if (!state.enabled) return
  const n = sequence
  const turn = await api.request('event', { id, count })
  if (turn && sequence === n && !press && pose !== 'fall_glide') answer(turn)
}
function touch(
  zone: Zone | undefined,
  feedback = streak.touch(zone, performance.now()),
) {
  if (!zone || !feedback) {
    happy()
    return
  }
  if (pose === 'fall_glide') y = ground()
  const sprite = config.states[feedback.action]
  change(
    feedback.action,
    'duration_ms' in sprite ? sprite.duration_ms : 2500,
    zone.particles,
  )
  const custom = currentTheme().touch?.[zone.id]
  const pool = custom?.length ? custom : zone.local_dialogues
  void line(pick(pool), 3600, zone.id)
  void eventReply(zone.id, feedback.count)
}
function greet() {
  const hour = new Date().getHours()
  say(
    hour >= 5 && hour < 12
      ? 'greeting_morning'
      : hour >= 12 && hour < 18
        ? 'greeting_afternoon'
        : 'greeting_night',
    5000,
  )
}
function change(next: Pose, ms = 0, particle?: string) {
  const t = performance.now()
  pose = next
  document.body.dataset.pose = pose
  started = t
  until = ms ? t + ms : 0
  if (next === 'idle') {
    blink =
      t + random(...(config.states.idle.blink_interval_ms as [number, number]))
    schedule(t)
    if (focusing && !press) {
      x = right() - 10
      y = ground()
    }
  }
  if (
    particle !== 'none' &&
    (particle || next === 'happy' || next === 'skill_canopy')
  ) {
    const n = next === 'happy' ? Math.floor(random(6, 11)) : 16
    const types = particle
      ? [particle]
      : next === 'skill_canopy'
        ? config.states.skill_canopy.particles
        : config.states.happy.particles
    for (let i = 0; i < n; i++)
      particles.push({
        t: t + random(0, 400),
        dx: random(-0.48, 0.48),
        dy: random(0.45, 0.88),
        kind: types[i % types.length],
      })
  }
}
function happy() {
  if (pose === 'fall_glide') y = ground()
  interact()
  change('happy', config.states.happy.duration_ms)
  say('pet_happy', 2600)
}
function skill() {
  if (pose === 'fall_glide') y = ground()
  interact()
  change('skill_canopy', config.states.skill_canopy.duration_ms)
  say('skill_canopy')
}
function release() {
  const now = performance.now()
  if (pose === 'drag') {
    recentDrags = recentDrags.filter((t) => now - t < 10000)
    recentDrags.push(now)
  }
  press = undefined
  if (ground() - y > 40) {
    vy = 0
    fallX = x
    change('fall_glide')
    say('fall_glide', 2200)
  } else {
    y = ground()
    change('idle')
    checkDrags()
  }
}
function checkDrags() {
  if (recentDrags.length >= 3) {
    recentDrags = []
    void eventReply('drag_repeated', 3)
  }
}
function pointer(px: number, py: number) {
  const t = performance.now(),
    dx = px - cursor.x
  cursor = { x: px, y: py }
  if (press) {
    if (pose !== 'drag' && Math.hypot(px - press.x, py - press.y) > 4) {
      clearTimeout(clickTimer)
      tilt = target = 0
      change('drag')
      say('drag_start')
    }
    if (pose === 'drag') {
      const m = config.states.drag.motion
      target = clamp(
        ((dx * 16.67) / Math.max(5, t - press.time)) * m.velocity_to_angle,
        -m.max_angle_deg,
        m.max_angle_deg,
      )
      press.time = t
      x = px - press.dx
      y = py - press.dy
      limit()
    }
  } else if (
    !opt.pass &&
    hit &&
    (pose === 'idle' || pose === 'happy' || pose === 'walk') &&
    Math.abs(px - x) < opt.size * 0.24 &&
    py < y - opt.size * 0.49 &&
    py > y - opt.size * 0.84 &&
    Math.abs(dx) > 2
  ) {
    if (t - previousStroke > 360) strokes = 0
    else if (dx * previousDX < 0) strokes++
    previousDX = dx
    previousStroke = t
    if (strokes >= 2) {
      strokes = 0
      touch(zones.find((z) => z.id === 'head'))
    }
  }
}
window.onpointerdown = (e) => {
  if (e.target === star || !hit || opt.pass) return
  if (changing) abortAutoDress()
  cursor = { x: e.screenX, y: e.screenY }
  updateHit()
  if (!hit) return
  pressedZone = selected
  stopAudio()
  if (state.voice) void api.request('stopVoice')
  interact()
  waking = pose === 'sleep'
  if (waking) {
    change('idle')
    shownUntil = 0
  }
  if (e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  cursor = { x: e.screenX, y: e.screenY }
  press = {
    ...cursor,
    dx: cursor.x - x,
    dy: cursor.y - y,
    time: performance.now(),
  }
}
window.onpointermove = (e) => {
  if (press) pointer(e.screenX, e.screenY)
}
window.onpointercancel = () => {
  if (press) release()
}
window.onpointerup = (e) => {
  if (!press || e.button !== 0) return
  interact()
  if (pose === 'drag') {
    streak.touch(undefined, performance.now())
    lastClick = -1000
    release()
    return
  }
  press = undefined
  if (waking) return
  const t = performance.now()
  const zone = pressedZone
  const feedback = streak.touch(zone, t)
  // Keep the classic double-click unless it reaches a zone-specific threshold.
  if (t - lastClick < 320) {
    clearTimeout(clickTimer)
    lastClick = -1000
    if (zone && feedback && feedback.count >= zone.streak_threshold)
      touch(zone, feedback)
    else skill()
  } else {
    lastClick = t
    clickTimer = window.setTimeout(() => {
      if (!press) touch(zone, feedback)
    }, 320)
  }
}
window.oncontextmenu = (e) => {
  e.preventDefault()
  if (hit && !opt.pass) api.menu()
}
function advance(t: number, dt: number) {
  const s = config.states
  if (changing) {
    const elapsed = t - changing.started
    if (elapsed >= 550 && elapsed < 1100) {
      const u = clamp((elapsed - 550) / 550, 0, 1)
      x = changing.originX + (changing.boothX - changing.originX) * u
    } else if (elapsed >= 1100 && elapsed < 2420) {
      x = changing.boothX
      if (elapsed >= 1350 && !changing.swapped) {
        changing.swapped = true
        pruneTextures = true
        wornFrames = changing.target.frames
        currentOutfitId = changing.target.id
        const rest = Object.values(wornFrames).filter((f) => !images.has(f))
        if (rest.length)
          void Promise.all(rest.map((f) => load(f).catch(() => {})))
        void api.request('dress', { outfit: changing.target.id })
      }
      if (elapsed >= 1500 && !changing.rustled) {
        changing.rustled = true
        void line('窸窸窣窣……', 850)
        for (let i = 0; i < 10; i++)
          particles.push({
            t: t + random(0, 380),
            dx: random(-0.28, 0.28),
            dy: random(0.72, 1.08),
            kind: i % 2 ? 'white_petal' : 'violet_sparkle',
          })
      }
    } else if (elapsed >= 2420 && elapsed < 3350) {
      const u = clamp((elapsed - 2420) / 580, 0, 1)
      x = changing.boothX + (changing.originX - changing.boothX) * u
      if (!changing.revealed) {
        changing.revealed = true
        flashAt = t
        for (let i = 0; i < 18; i++)
          particles.push({
            t: t + random(0, 260),
            dx: random(-0.55, 0.55),
            dy: random(0.36, 0.96),
            kind: i % 2 ? 'white_petal' : 'violet_sparkle',
          })
        const lines = currentTheme().dress
        void line(
          pick(lines?.length ? lines : ['换好啦！这样感觉怎么样？']),
          3400,
        )
      }
    } else if (elapsed >= 3350) {
      x = changing.originX
      changing = undefined
      scheduleAutoDress(t)
      change('happy', 1400)
    }
    return
  }
  if (press) {
    if (pose !== 'drag' && t - press.time > 250) {
      change('drag')
      say('drag_start')
      tilt = target = 0
    }
    if (t - press.time > 55) target = 0
    tilt += (target - tilt) * (1 - s.drag.motion.damping ** (dt * 60))
    return
  }
  if (pose === 'fall_glide') {
    const theme = currentTheme()
    if (theme.hasParasol) {
      const m = s.fall_glide.motion
      vy = Math.min(m.terminal_velocity_y, vy + m.gravity_px_per_sec2 * dt)
      y += vy * dt
      x =
        fallX +
        m.horizontal_sway_amp_px * wave(t - started, m.horizontal_sway_period_ms)
      if (y >= ground()) {
        y = ground()
        landed = t
        change('idle')
        checkDrags()
      }
    } else {
      vy = Math.min(620, vy + 1150 * dt)
      y += vy * dt
      x = fallX
      if (y >= ground()) {
        y = ground()
        landed = t
        change('happy', 1100, 'white_petal')
        if (theme.land?.length) void line(pick(theme.land), 2600)
        checkDrags()
      }
    }
    limit()
    return
  }
  if (pendingBreak) {
    pendingBreak = false
    interact()
    change('alert_focus', s.alert_focus.duration_ms)
    say('focus_break', 5000)
  }
  if (until && t >= until) change('idle')
  if (focusing || rest) return
  if (
    opt.autoDress &&
    pose === 'idle' &&
    t >= nextAutoDress &&
    t - lastInteraction > 15000
  ) {
    scheduleAutoDress(t)
    startAutoDress()
    return
  }
  if (
    (pose === 'idle' || pose === 'walk') &&
    t - lastInteraction >= s.sleep.idle_timeout_sec * 1000
  ) {
    change('sleep')
    say('sleep')
  }
  if (pose === 'walk') {
    x += dir * dt * s.walk.speed_px_per_sec
    if (x <= left() || x >= right()) {
      dir *= -1
      limit()
    }
  } else if (pose === 'idle' && t >= nextAI) {
    schedule(t)
    const r = Math.random()
    if (r >= 0.9) {
      greet()
      const hour = new Date().getHours()
      if (hour >= 23 || hour < 5) void eventReply('late_night_care', 1)
    } else if (r >= 0.6 && opt.roam) {
      dir = Math.random() < 0.5 ? -1 : 1
      change('walk', random(2500, 6300))
    }
  }
}

function drawThemedHalo(
  t: number,
  cx: number,
  cy: number,
  width: number,
  alpha: number,
  theme: OutfitTheme,
) {
  const h = theme.halo
  const radius = width * 0.44
  const rot = (t * 24 * Math.PI) / 180000
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(cx, cy)

  // Soft radial aura behind the ring
  const aura = ctx.createRadialGradient(0, 0, radius * 0.25, 0, 0, radius * 1.15)
  aura.addColorStop(0, h.glow + '00')
  aura.addColorStop(0.72, h.glow + '36')
  aura.addColorStop(0.92, h.primary + '55')
  aura.addColorStop(1, h.primary + '00')
  ctx.fillStyle = aura
  ctx.beginPath()
  ctx.arc(0, 0, radius * 1.15, 0, Math.PI * 2)
  ctx.fill()

  ctx.shadowBlur = 14
  ctx.shadowColor = h.glow

  // Outer rotating ring
  ctx.save()
  ctx.rotate(rot)
  ctx.strokeStyle = h.primary
  ctx.lineWidth = Math.max(2, width * 0.012)
  if (h.motif === 'tech') {
    for (let i = 0; i < 6; i++) {
      const a0 = (i * Math.PI) / 3
      ctx.beginPath()
      ctx.arc(0, 0, radius, a0 + 0.08, a0 + Math.PI / 3 - 0.14)
      ctx.stroke()
    }
  } else {
    ctx.beginPath()
    ctx.arc(0, 0, radius, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Motif ornaments along the outer ring
  const count = h.motif === 'lace' ? 12 : h.motif === 'bubble' ? 10 : 8
  for (let i = 0; i < count; i++) {
    const ang = (i * Math.PI * 2) / count
    const ox = Math.cos(ang) * radius
    const oy = Math.sin(ang) * radius
    ctx.save()
    ctx.translate(ox, oy)
    ctx.rotate(ang + Math.PI / 2)
    if (h.motif === 'lace') {
      ctx.strokeStyle = h.secondary
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.arc(0, 0, radius * 0.14, Math.PI, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = i % 2 ? h.accent : h.primary
      ctx.beginPath()
      ctx.arc(0, -radius * 0.14, 2.8, 0, Math.PI * 2)
      ctx.fill()
    } else if (h.motif === 'cloud') {
      ctx.strokeStyle = h.secondary
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.arc(-5, 0, 5, Math.PI, 0)
      ctx.arc(5, 0, 5, Math.PI, 0)
      ctx.stroke()
      ctx.fillStyle = h.accent
      ctx.beginPath()
      ctx.moveTo(0, -9)
      ctx.lineTo(4, -4)
      ctx.lineTo(0, 1)
      ctx.lineTo(-4, -4)
      ctx.closePath()
      ctx.fill()
    } else if (h.motif === 'constellation') {
      ctx.fillStyle = i % 2 ? h.secondary : h.accent
      const s = i % 2 ? 7 : 5
      ctx.beginPath()
      ctx.moveTo(0, -s)
      ctx.lineTo(s * 0.28, -s * 0.28)
      ctx.lineTo(s, 0)
      ctx.lineTo(s * 0.28, s * 0.28)
      ctx.lineTo(0, s)
      ctx.lineTo(-s * 0.28, s * 0.28)
      ctx.lineTo(-s, 0)
      ctx.lineTo(-s * 0.28, -s * 0.28)
      ctx.closePath()
      ctx.fill()
    } else if (h.motif === 'moonstar') {
      ctx.fillStyle = i % 2 ? h.secondary : h.accent
      if (i % 2 === 0) {
        ctx.beginPath()
        ctx.arc(0, 0, 5.5, 0.3, Math.PI * 1.7)
        ctx.arc(2.5, 0, 4.2, Math.PI * 1.65, 0.35, true)
        ctx.closePath()
        ctx.fill()
      } else {
        ctx.beginPath()
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2)
        ctx.fill()
      }
    } else if (h.motif === 'bubble') {
      const r = i % 2 ? 6.5 : 4.2
      ctx.strokeStyle = h.accent
      ctx.fillStyle = h.primary + '44'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(-r * 0.3, -r * 0.3, r * 0.24, 0, Math.PI * 2)
      ctx.fill()
    } else if (h.motif === 'snowflake') {
      ctx.strokeStyle = i % 2 ? h.secondary : h.accent
      ctx.lineWidth = 1.5
      const r = 6.5
      for (let k = 0; k < 3; k++) {
        const ka = (k * Math.PI) / 3
        ctx.beginPath()
        ctx.moveTo(-Math.cos(ka) * r, -Math.sin(ka) * r)
        ctx.lineTo(Math.cos(ka) * r, Math.sin(ka) * r)
        ctx.stroke()
      }
    } else if (h.motif === 'tech') {
      ctx.fillStyle = i % 2 ? h.secondary : h.accent
      ctx.fillRect(-3.5, -3.5, 7, 7)
      ctx.strokeStyle = h.primary
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.moveTo(0, -10)
      ctx.lineTo(0, -5)
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.restore()

  // Counter-rotating inner filigree ring
  ctx.save()
  ctx.rotate(-rot * 0.75)
  ctx.strokeStyle = h.secondary
  ctx.lineWidth = Math.max(1.2, width * 0.007)
  ctx.setLineDash(h.motif === 'tech' ? [10, 6] : [5, 7])
  ctx.beginPath()
  ctx.arc(0, 0, radius * 0.84, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.restore()

  ctx.restore()
}

function effects(t: number, cx: number, cy: number, size: number) {
  const h = currentTheme().halo
  ctx.save()
  ctx.textAlign = 'center'
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i],
      u = (t - p.t) / 1550
    if (u > 1) {
      particles.splice(i, 1)
      continue
    }
    if (u < 0) continue
    ctx.save()
    ctx.translate(
      cx + size * p.dx * (0.65 + u) + 10 * wave(u, 1),
      cy - size * (p.dy - 0.36 * u * u),
    )
    ctx.rotate(p.dx * 8 + u * 4)
    ctx.globalAlpha = Math.sin(Math.PI * u)
    ctx.shadowBlur = 7
    ctx.shadowColor = h.glow
    if (p.kind === 'sleep_zzz') {
      ctx.fillStyle = '#fff'
      ctx.font = '16px serif'
      ctx.fillText('z', 0, 0)
    } else if (p.kind === 'white_petal') {
      ctx.fillStyle = h.petal
      ctx.beginPath()
      ctx.ellipse(0, 0, 2.5, 5, 0, 0, 7)
      ctx.fill()
    } else {
      ctx.fillStyle = h.accent
      ctx.font = '18px serif'
      ctx.fillText(p.kind === 'amethyst_shard' ? h.shard : h.sparkle, 0, 0)
    }
    ctx.restore()
  }
  if (pose === 'sleep')
    for (let i = 0; i < 4; i++) {
      const u = ((t - started) / 3400 + i / 4) % 1
      ctx.globalAlpha = Math.sin(Math.PI * u)
      ctx.fillStyle = h.accent
      ctx.font = 'bold ' + (12 + u * 10) + 'px serif'
      ctx.shadowBlur = 4
      ctx.shadowColor = h.glow
      ctx.fillText(
        i === 0 ? '☾' : 'z',
        cx + size * (0.23 + 0.18 * u),
        cy - size * (0.61 + 0.39 * u),
      )
    }
  ctx.restore()
}
// Reuse the last painted transform for pointer events between animation frames.
let inverse: DOMMatrix, currentFile: string
function updateHit() {
  if (!inverse) return
  const d = devicePixelRatio,
    size = opt.size,
    file = currentFile
  const point = inverse.transformPoint({
    x: (cursor.x - originX) * d,
    y: (cursor.y - originY) * d,
  })
  const u = Math.floor((point.x * MASK_SIZE) / size),
    v = Math.floor((point.y * MASK_SIZE) / size)
  const mask =
    u >= 0 && v >= 0 && u < MASK_SIZE && v < MASK_SIZE
      ? maskFor(file)
      : undefined
  const alpha = mask ? mask[(v * MASK_SIZE + u) * 4 + 3] : 0
  selected = locate(zones, point.x / size, point.y / size, alpha)
  const overStar =
    !star.hidden &&
    Math.hypot(
      cursor.x - originX - star.offsetLeft - 15,
      cursor.y - originY - star.offsetTop - 15,
    ) < 15
  const active = !!press || (!opt.pass && (alpha > 20 || overStar))
  if (active !== hit) {
    hit = active
    api.hit(hit)
  }
}
function drawFittingBooth(
  bx: number,
  by: number,
  size: number,
  alpha: number,
  curtainClose: number,
  shake: number,
  backLayer: boolean,
) {
  const w = size * 0.82
  const h = size * 1.06
  const archR = w * 0.5
  const bodyTop = -h + archR * 0.62
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.translate(bx + shake, by)
  if (backLayer) {
    ctx.beginPath()
    ctx.moveTo(-w / 2, 0)
    ctx.lineTo(-w / 2, bodyTop)
    ctx.quadraticCurveTo(0, -h - archR * 0.28, w / 2, bodyTop)
    ctx.lineTo(w / 2, 0)
    ctx.closePath()
    const bg = ctx.createLinearGradient(0, -h, 0, 0)
    bg.addColorStop(0, 'rgba(34, 24, 58, 0.94)')
    bg.addColorStop(0.55, 'rgba(48, 34, 78, 0.92)')
    bg.addColorStop(1, 'rgba(26, 19, 44, 0.96)')
    ctx.fillStyle = bg
    ctx.fill()
    const lamp = ctx.createRadialGradient(
      0,
      bodyTop + 16,
      2,
      0,
      bodyTop + 32,
      w * 0.65,
    )
    lamp.addColorStop(0, 'rgba(255, 236, 185, 0.55)')
    lamp.addColorStop(1, 'rgba(255, 236, 185, 0)')
    ctx.fillStyle = lamp
    ctx.fill()
    ctx.fillStyle = '#3b2b52'
    ctx.fillRect(-w / 2 - 4, -5, w + 8, 7)
    ctx.strokeStyle = 'rgba(244, 228, 193, 0.6)'
    ctx.lineWidth = 1.2
    ctx.strokeRect(-w / 2 - 4, -5, w + 8, 7)
  } else {
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(-w / 2, 0)
    ctx.lineTo(-w / 2, bodyTop)
    ctx.quadraticCurveTo(0, -h - archR * 0.28, w / 2, bodyTop)
    ctx.lineTo(w / 2, 0)
    ctx.closePath()
    ctx.clip()
    const panelW = w * (0.14 + 0.38 * curtainClose)
    for (const side of [-1, 1] as const) {
      const x0 = side === -1 ? -w / 2 : w / 2 - panelW
      const grad = ctx.createLinearGradient(x0, 0, x0 + panelW, 0)
      grad.addColorStop(0, '#3a225c')
      grad.addColorStop(0.5, '#59368a')
      grad.addColorStop(1, '#311b4f')
      ctx.fillStyle = grad
      ctx.fillRect(x0, -h - 14, panelW, h + 16)
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.22)'
      ctx.lineWidth = 1.2
      for (let i = 1; i <= 3; i++) {
        const px = x0 + (panelW * i) / 4
        ctx.beginPath()
        ctx.moveTo(px, -h - 10)
        ctx.lineTo(px, 0)
        ctx.stroke()
      }
      const edge = side === -1 ? x0 + panelW - 1.5 : x0 + 1.5
      ctx.strokeStyle = 'rgba(244, 228, 193, 0.85)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(edge, -h - 10)
      ctx.lineTo(edge, 0)
      ctx.stroke()
    }
    ctx.restore()
    ctx.strokeStyle = '#f4e4c1'
    ctx.lineWidth = 2.4
    ctx.shadowBlur = 10
    ctx.shadowColor = 'rgba(167, 139, 250, 0.75)'
    ctx.beginPath()
    ctx.moveTo(-w / 2, 0)
    ctx.lineTo(-w / 2, bodyTop)
    ctx.quadraticCurveTo(0, -h - archR * 0.28, w / 2, bodyTop)
    ctx.lineTo(w / 2, 0)
    ctx.stroke()
    ctx.fillStyle = '#fde68a'
    ctx.font = '14px serif'
    ctx.textAlign = 'center'
    ctx.fillText('✦', 0, -h - archR * 0.14)
  }
  ctx.restore()
}
function draw(t: number) {
  const size = opt.size,
    s = config.states,
    a = t - started,
    theme = currentTheme()
  const anchorX = changing ? changing.originX : x
  const ox = Math.round(
    clamp(anchorX - innerWidth / 2, area.x, area.x + area.width - innerWidth),
  )
  const oy = Math.round(
    clamp(y - size - 132, area.y, area.y + area.height - innerHeight),
  )
  if (ox !== originX || oy !== originY) {
    api.move(ox, oy)
    originX = ox
    originY = oy
  }
  const cx = x - ox,
    cy = y - oy,
    d = devicePixelRatio
  if (
    canvas.width !== Math.round(innerWidth * d) ||
    canvas.height !== Math.round(innerHeight * d)
  ) {
    canvas.width = Math.round(innerWidth * d)
    canvas.height = Math.round(innerHeight * d)
  }
  ctx.setTransform(d, 0, 0, d, 0, 0)
  ctx.clearRect(0, 0, innerWidth, innerHeight)
  let boothAlpha = 0,
    curtainClose = 0,
    boothShake = 0,
    hideChar = false
  if (changing) {
    const elapsed = t - changing.started
    boothAlpha =
      elapsed < 420
        ? clamp(elapsed / 420, 0, 1)
        : elapsed > 2950
          ? 1 - clamp((elapsed - 2950) / 400, 0, 1)
          : 1
    curtainClose =
      elapsed < 1050
        ? 0
        : elapsed < 1300
          ? clamp((elapsed - 1050) / 250, 0, 1)
          : elapsed < 2250
            ? 1
            : elapsed < 2530
              ? 1 - clamp((elapsed - 2250) / 280, 0, 1)
              : 0
    if (elapsed >= 1380 && elapsed < 2180)
      boothShake = Math.sin((elapsed - 1380) * 0.028) * 3.2
    hideChar = curtainClose > 0.82
    drawFittingBooth(
      changing.boothX - ox,
      cy + 2,
      size,
      boothAlpha,
      curtainClose,
      boothShake,
      true,
    )
  }
  let file = s[pose].frames[0],
    lift = 0,
    angle = 0,
    sx = 1,
    sy = 1
  if (changing) {
    const elapsed = t - changing.started
    if (elapsed >= 550 && elapsed < 1100) {
      file = walkFrame(s.walk, elapsed)
      sx = changing.side
      lift = 2.2 * Math.abs(wave(elapsed, s.walk.motion.period_ms))
    } else if (elapsed >= 2420 && elapsed < 3000) {
      file = walkFrame(s.walk, elapsed)
      sx = -changing.side
      lift = 4 * Math.abs(wave(elapsed, 420))
    } else if (elapsed >= 3000) {
      file = s.happy.frames[0]
      lift = 6 * Math.abs(wave(elapsed, 500))
    }
  } else
  switch (pose) {
    case 'shy_pout':
    case 'poke_face': {
      const m = s[pose].motion,
        w = wave(a, m.period_ms)
      angle = m.tilt_deg * w
      lift = m.amplitude_y_px * w
      break
    }
    case 'tease_feet':
    case 'tickle_belly': {
      const m = s[pose].motion
      lift =
        m.hop_height_px *
        Math.abs(wave(a, 2 * m.period_ms)) *
        Math.exp(-a / 1500)
      break
    }
    case 'thinking':
    case 'hold_hand': {
      const m = s[pose].motion,
        w = wave(a, m.period_ms)
      lift = m.amplitude_y_px * w
      sy += m.scale_y_amp * w
      break
    }
    case 'idle': {
      const m = s.idle.motion,
        w = wave(a, m.period_ms)
      if (t >= blink + s.idle.blink_duration_ms)
        blink = t + random(...(s.idle.blink_interval_ms as [number, number]))
      if (t >= blink) file = s.idle.frames[1]
      lift = m.amplitude_y_px * w
      sy +=
        w * m.scale_y_amp -
        0.08 * Math.sin(Math.PI * clamp((t - landed) / 280, 0, 1))
      break
    }
    case 'walk': {
      file = walkFrame(s.walk, a)
      const m = s.walk.motion,
        w = wave(a, m.period_ms)
      sx = dir
      angle = m.tilt_deg * 0.45 * w
      lift = m.amplitude_y_px * Math.abs(w)
      break
    }
    case 'drag':
      angle = tilt
      break
    case 'fall_glide': {
      if (theme.hasParasol) {
        const m = s.fall_glide.motion
        angle = m.sway_tilt_deg * wave(a, m.horizontal_sway_period_ms)
      } else {
        file = s.happy.frames[0]
        angle = 4 * dir
        sx = 0.96
        sy = 1.05
      }
      break
    }
    case 'happy': {
      const m = s.happy.motion
      lift =
        m.hop_height_px *
        Math.abs(wave(a, m.period_ms * 2)) *
        Math.exp(-a / 1200)
      if (!theme.hasParasol && t - landed < 380) {
        const sq = Math.sin(Math.PI * clamp((t - landed) / 380, 0, 1))
        sy -= 0.14 * sq
        sx *= 1 + 0.11 * sq
      }
      break
    }
    case 'skill_canopy': {
      const m = s.skill_canopy.motion
      lift =
        (m.lift_y_px + m.amplitude_y_px * wave(a, m.period_ms)) *
        clamp(Math.min(a, until - t) / 300, 0, 1)
      break
    }
    case 'sleep':
      sy += s.sleep.motion.scale_y_amp * wave(a, s.sleep.motion.period_ms)
      break
    case 'alert_focus':
      lift =
        s.alert_focus.motion.amplitude_y_px *
        wave(a, s.alert_focus.motion.period_ms)
      angle = 1.8 * wave(a, 2400)
  }
  if (!changing && (pose === 'skill_canopy' || focusing || t < ringUntil)) {
    const r = config.vfx.thorns_ring
    const width =
      size *
      (r.pulse_scale_min +
        (r.pulse_scale_max - r.pulse_scale_min) *
          (0.5 + 0.5 * wave(t, r.pulse_period_ms)))
    const alpha = Math.max(
      t < ringUntil ? 0.85 : focusing ? 0.25 : 0,
      pose === 'skill_canopy' ? clamp(Math.min(a, until - t) / 400, 0, 1) : 0,
    )
    if (theme.halo.motif === 'thorns') {
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.translate(cx, cy - size * 0.49 - lift)
      ctx.rotate((t * r.rotate_deg_per_sec * Math.PI) / 180000)
      const ringImg = images.get(r.file)
      if (ringImg) ctx.drawImage(ringImg, -width / 2, -width / 2, width, width)
      ctx.restore()
    } else {
      drawThemedHalo(t, cx, cy - size * 0.49 - lift, width, alpha, theme)
    }
  }
  ctx.save()
  ctx.translate(cx, cy - size * 0.465 - lift)
  ctx.rotate((angle * Math.PI) / 180)
  ctx.scale(sx, sy)
  ctx.translate(-size / 2, -size / 2)
  file = dressedFrame(file, wornFrames, (url) => images.has(url))
  const spriteImg =
    images.get(file) ?? images.get(config.states.idle.frames[0])
  if (!hideChar && spriteImg) ctx.drawImage(spriteImg, 0, 0, size, size)
  if (t - flashAt < 650) {
    ctx.save()
    const glow = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size * 0.5,
    )
    glow.addColorStop(0, theme.halo.flash)
    glow.addColorStop(1, theme.halo.glow + '00')
    ctx.globalAlpha =
      0.55 * Math.sin(Math.PI * clamp((t - flashAt) / 650, 0, 1))
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, size, size)
    ctx.restore()
  }
  if (state.debug) {
    ctx.lineWidth = 1
    for (const z of zones) {
      const r = z.rect
      ctx.strokeStyle = z === selected ? '#ffe48f' : '#66f5ff'
      ctx.strokeRect(r.x * size, r.y * size, r.w * size, r.h * size)
    }
  }
  star.hidden =
    opt.pass ||
    !!press ||
    Math.hypot(cursor.x - x, cursor.y - y + size / 2) > size * 0.83
  star.style.left = clamp(cx + size * 0.37 - 15, 4, innerWidth - 34) + 'px'
  star.style.top = clamp(cy - size * 0.81, 4, innerHeight - 34) + 'px'
  inverse = ctx.getTransform().inverse()
  currentFile = file
  // Evict previous outfit textures only after the new hit mask is active.
  if (pruneTextures) {
    pruneTextures = false
    const active = new Set(Object.values(wornFrames))
    for (const key of images.keys())
      if (key.startsWith('file:') && !active.has(key)) {
        images.delete(key)
        masks.delete(key)
      }
  }
  updateHit()
  ctx.restore()
  if (changing)
    drawFittingBooth(
      changing.boothX - ox,
      cy + 2,
      size,
      boothAlpha,
      curtainClose,
      boothShake,
      false,
    )
  effects(t, cx, cy, size)
  bubble.classList.toggle('visible', t < shownUntil)
  if (t < shownUntil) {
    const w = bubble.offsetWidth,
      h = bubble.offsetHeight
    let bx = cx - w / 2,
      by = cy - size - lift - h - 4
    if (by < 8) {
      bx = cx < innerWidth / 2 ? cx + size * 0.42 : cx - size * 0.42 - w
      by = cy - size * 0.78
    }
    bubble.style.left = clamp(bx, 8, innerWidth - w - 8) + 'px'
    bubble.style.top = clamp(by, 8, innerHeight - h - 8) + 'px'
  }
}
let last = 0
function frame(t: number) {
  if (
    !document.hidden &&
    t - last >=
      ((pose === 'idle' || pose === 'sleep') && !press && !changing ? 30 : 14)
  ) {
    advance(t, Math.min(0.08, (t - last) / 1000))
    draw(t)
    last = t
  }
  requestAnimationFrame(frame)
}
api.listen(async (e) => {
  if (e.kind === 'init') {
    zones = e.zones
    state = e.state
    config = e.config
    area = e.area
    opt = e.options
    const theme = config.theme
    for (const [name, value] of Object.entries({
      bg: theme.bubble_bg,
      border: theme.bubble_border,
      text: theme.text_primary,
      gold: theme.accent_gold,
    }))
      bubble.style.setProperty('--' + name, value)
    const firstFrame = config.states.idle.frames[0]
    closetCache = e.closet
    currentOutfitId = e.closet.look.outfit
    const activeOutfit = e.closet.outfits.find(
      (o) => o.id === e.closet.look.outfit,
    )
    const initialFiles = [firstFrame]
    if (activeOutfit?.frames[firstFrame])
      initialFiles.push(activeOutfit.frames[firstFrame])
    await Promise.all(initialFiles.map((f) => load(f).catch(() => {})))
    wornFrames = activeOutfit?.frames ?? {}
    x = right() - 36
    y = ground()
    interact()
    scheduleAutoDress(performance.now(), true)
    change('idle')
    greet()
    draw(performance.now())
    api.ready()
    requestAnimationFrame(frame)
    const restFiles = [
      ...Object.values(config.states).flatMap((s) => s.frames),
      config.vfx.thorns_ring.file,
      ...Object.values(wornFrames),
    ].filter((f) => !images.has(f))
    void Promise.all(restFiles.map((f) => load(f).catch(() => {})))
  } else if (!config) return
  else if (e.kind === 'state') {
    state = e.state
    if (!state.voice || !state.volume) stopAudio()
    else if (audio) audio.volume = state.volume / 100
  } else if (e.kind === 'thinking') {
    interact()
    if (!press && pose !== 'fall_glide') change('thinking', 24000)
    void line('···', 24000)
  } else if (e.kind === 'notice') {
    if (pose === 'thinking') change('idle')
    void line(e.text, 5200)
  } else if (e.kind === 'answer') answer(e.turn)
  else if (e.kind === 'cursor') {
    if (!press) {
      pointer(e.x, e.y)
      updateHit()
    }
  } else if (e.kind === 'area') {
    const next = e.area
    if (
      area.x === next.x &&
      area.y === next.y &&
      area.width === next.width &&
      area.height === next.height
    )
      return
    area = next
    if (!press && pose !== 'fall_glide') y = ground()
    limit()
  } else if (e.kind === 'settings') {
    const old = opt
    opt = e.options
    const isAutoSync = changing && opt.outfit === changing.target.id
    if (changing && !isAutoSync && old.outfit !== opt.outfit)
      abortAutoDress(true)
    const changed = old.outfit !== opt.outfit && !isAutoSync
    void dress(e.closet, changed)
    if (!old.autoDress && opt.autoDress)
      scheduleAutoDress(performance.now(), true)
    if (old.size !== opt.size || (!old.pass && opt.pass && press)) {
      abortAutoDress()
      press = undefined
      if (pose === 'drag' || pose === 'fall_glide') change('idle')
      y = ground()
      limit()
    }
    if (pose === 'walk' && !opt.roam) change('idle')
  } else {
    interact()
    if (e.name === 'auto_dress') {
      if (pose === 'sleep') change('idle')
      startAutoDress()
      return
    }
    if (changing) abortAutoDress()
    if (e.name === 'break') {
      focusing = false
      rest = true
      pendingBreak = true
      return
    }
    if (e.name === 'wake') {
      if (pose === 'sleep') change('idle')
      return
    }
    if (e.name === 'stop') {
      focusing = rest = pendingBreak = false
      shownUntil = 0
      return
    }
    press = undefined
    clearTimeout(clickTimer)
    y = ground()
    if (e.name === 'focus') {
      focusing = true
      rest = false
      x = right() - 10
    }
    skill()
    if (e.name === 'focus') say('focus_start', 4200)
  }
})
