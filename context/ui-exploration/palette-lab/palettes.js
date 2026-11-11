/* 色票來源：design-generate-guide.md。共用資料只含設計設定。 */
const palettes = [
  {
    "id": "p01",
    "name": "河岸玉色",
    "english": "River Jade",
    "mode": "混合",
    "weights": [
      50,
      25,
      20,
      5
    ],
    "description": "水邊觀察工具，清爽、有內容層次，避開奶油白手帳感",
    "tokens": {
      "canvas": "#EEF2ED",
      "surface": "#FAFCF8",
      "surface-alt": "#E2EAE2",
      "border": "#C5D1C7",
      "text": "#223B32",
      "muted": "#52665B",
      "nav": "#24483D",
      "nav-text": "#EFF5EC",
      "primary": "#28604B",
      "on-primary": "#FFFFFF",
      "accent": "#B88A58",
      "accent-soft": "#DCEADF"
    }
  },
  {
    "id": "p02",
    "name": "溪石與銅",
    "english": "Streamstone Copper",
    "mode": "混合",
    "weights": [
      40,
      20,
      30,
      10
    ],
    "description": "溪邊岩石、金屬釣具與測量工具",
    "tokens": {
      "canvas": "#E9EEF0",
      "surface": "#F8FAFB",
      "surface-alt": "#DFE7EB",
      "border": "#C1CDD3",
      "text": "#283D48",
      "muted": "#50616D",
      "nav": "#2E434D",
      "nav-text": "#EFF3F4",
      "primary": "#8B4E31",
      "on-primary": "#FFFFFF",
      "accent": "#628C90",
      "accent-soft": "#E8E1D9"
    }
  },
  {
    "id": "p03",
    "name": "蘆葦沙岸",
    "english": "Reed & Sand",
    "mode": "淺色",
    "weights": [
      35,
      45,
      15,
      5
    ],
    "description": "陽光下的河岸、沙地與簡單野外用品",
    "tokens": {
      "canvas": "#ECE5D6",
      "surface": "#FAF7EF",
      "surface-alt": "#E8DFCA",
      "border": "#C8BCA4",
      "text": "#3B3529",
      "muted": "#665C46",
      "nav": "#DDD4BE",
      "nav-text": "#373D2C",
      "primary": "#884C32",
      "on-primary": "#FFFFFF",
      "accent": "#78864F",
      "accent-soft": "#E2E8D2"
    }
  },
  {
    "id": "p04",
    "name": "野外黃標",
    "english": "Trail Yellow",
    "mode": "深色",
    "weights": [
      15,
      50,
      25,
      10
    ],
    "description": "耐用裝備的辨識標籤，直接、醒目",
    "tokens": {
      "canvas": "#20231F",
      "surface": "#2D312A",
      "surface-alt": "#373D32",
      "border": "#555D4B",
      "text": "#F1F0E5",
      "muted": "#B7BEAA",
      "nav": "#191D18",
      "nav-text": "#E8EDDF",
      "primary": "#E2BC52",
      "on-primary": "#28291D",
      "accent": "#B8CB8D",
      "accent-soft": "#3D3D2A"
    }
  },
  {
    "id": "p05",
    "name": "岩灰紅標",
    "english": "Alpine Red",
    "mode": "混合",
    "weights": [
      20,
      35,
      40,
      5
    ],
    "description": "戶外量測設備與乾淨的地形工具",
    "tokens": {
      "canvas": "#EDEFF0",
      "surface": "#FFFFFF",
      "surface-alt": "#E3E7E9",
      "border": "#C4CDD1",
      "text": "#27343D",
      "muted": "#56636D",
      "nav": "#303E46",
      "nav-text": "#F1F3F4",
      "primary": "#A34435",
      "on-primary": "#FFFFFF",
      "accent": "#698C99",
      "accent-soft": "#E2EBEE"
    }
  },
  {
    "id": "p06",
    "name": "橄欖工具箱",
    "english": "Olive Kit",
    "mode": "混合",
    "weights": [
      25,
      40,
      15,
      20
    ],
    "description": "釣具箱、卡其裝備與戰術配置，但保留輕鬆感",
    "tokens": {
      "canvas": "#E5E5D5",
      "surface": "#F5F5E9",
      "surface-alt": "#DADFC5",
      "border": "#B8C09E",
      "text": "#353B26",
      "muted": "#5A624A",
      "nav": "#3D432D",
      "nav-text": "#F2F1DB",
      "primary": "#665038",
      "on-primary": "#FFFFFF",
      "accent": "#A38B35",
      "accent-soft": "#E9E2BD"
    }
  },
  {
    "id": "p07",
    "name": "湖面藍圖",
    "english": "Lake Blueprint",
    "mode": "淺色",
    "weights": [
      20,
      10,
      60,
      10
    ],
    "description": "優先把條件看懂，再決定怎麼釣",
    "tokens": {
      "canvas": "#F0F3F5",
      "surface": "#FFFFFF",
      "surface-alt": "#E4EBF0",
      "border": "#C3D0DA",
      "text": "#263C4C",
      "muted": "#536775",
      "nav": "#DEE7EC",
      "nav-text": "#294658",
      "primary": "#285E85",
      "on-primary": "#FFFFFF",
      "accent": "#C48A49",
      "accent-soft": "#DFEAF2"
    }
  },
  {
    "id": "p08",
    "name": "石墨儀表",
    "english": "Graphite Instrument",
    "mode": "深色",
    "weights": [
      15,
      10,
      55,
      20
    ],
    "description": "夜間使用的資料工具，帶一點策略遊戲的沉著感",
    "tokens": {
      "canvas": "#202429",
      "surface": "#2B3138",
      "surface-alt": "#353E47",
      "border": "#52606B",
      "text": "#EBF0F4",
      "muted": "#B2C0CB",
      "nav": "#181E24",
      "nav-text": "#E4EDF3",
      "primary": "#9CC5DD",
      "on-primary": "#1B3241",
      "accent": "#D09A7A",
      "accent-soft": "#354653"
    }
  },
  {
    "id": "p09",
    "name": "暮色紀錄",
    "english": "Dusk Ledger",
    "mode": "混合",
    "weights": [
      20,
      15,
      45,
      20
    ],
    "description": "傍晚整理釣行與策略，冷靜但有個性",
    "tokens": {
      "canvas": "#EEECEF",
      "surface": "#FCFAFC",
      "surface-alt": "#E5DFE8",
      "border": "#C9BDCE",
      "text": "#3B3045",
      "muted": "#6A5B73",
      "nav": "#41384C",
      "nav-text": "#F2ECF5",
      "primary": "#715279",
      "on-primary": "#FFFFFF",
      "accent": "#AF905A",
      "accent-soft": "#EADFEA"
    }
  },
  {
    "id": "p10",
    "name": "釣行掌機",
    "english": "Pocket Angler",
    "mode": "淺色",
    "weights": [
      20,
      15,
      20,
      45
    ],
    "description": "有掌機選單的親切感，但仍是一個可靠的記錄工具",
    "tokens": {
      "canvas": "#E3E6DC",
      "surface": "#F5F6EE",
      "surface-alt": "#D4DDCE",
      "border": "#AFBDA7",
      "text": "#293C30",
      "muted": "#4D614A",
      "nav": "#CBD4C3",
      "nav-text": "#293C30",
      "primary": "#783F62",
      "on-primary": "#FFFFFF",
      "accent": "#85974C",
      "accent-soft": "#E9DDE5"
    }
  },
  {
    "id": "p11",
    "name": "營地冒險",
    "english": "Camp Quest",
    "mode": "深色",
    "weights": [
      25,
      25,
      20,
      30
    ],
    "description": "營火旁整理裝備與下一趟計畫，帶溫暖的 RPG 選單感",
    "tokens": {
      "canvas": "#282523",
      "surface": "#37322C",
      "surface-alt": "#454033",
      "border": "#655E4E",
      "text": "#F2ECDF",
      "muted": "#C6BBA7",
      "nav": "#201F1C",
      "nav-text": "#F0E7D5",
      "primary": "#E5B387",
      "on-primary": "#35291E",
      "accent": "#9FBEC4",
      "accent-soft": "#494031"
    }
  },
  {
    "id": "p12",
    "name": "水域策略桌",
    "english": "Water Tactics",
    "mode": "深色",
    "weights": [
      30,
      20,
      20,
      30
    ],
    "description": "私人釣魚地圖與策略桌，遊戲感來自選擇與規劃",
    "tokens": {
      "canvas": "#1E3033",
      "surface": "#2B4042",
      "surface-alt": "#354C4D",
      "border": "#58716D",
      "text": "#EDF2E8",
      "muted": "#BBCBC0",
      "nav": "#17282B",
      "nav-text": "#EDF2E8",
      "primary": "#ECB198",
      "on-primary": "#382C28",
      "accent": "#BEC78C",
      "accent-soft": "#3D4D43"
    }
  },
  {
    "id": "p13",
    "name": "白瓷朱紅",
    "english": "Porcelain Light",
    "mode": "淺色",
    "weights": null,
    "description": "乾淨白瓷與醒目朱紅，如精密的實體工具。",
    "tokens": {
      "canvas": "#FAFAF7",
      "surface": "#FFFFFF",
      "surface-alt": "#F0F1EB",
      "border": "#C7CCC5",
      "text": "#1D2624",
      "muted": "#4B5B56",
      "nav": "#EAEDE8",
      "nav-text": "#1D2624",
      "primary": "#B93422",
      "on-primary": "#FFFFFF",
      "accent": "#C83F28",
      "accent-soft": "#FBE9E3"
    }
  },
  {
    "id": "p14",
    "name": "黑瓷朱紅",
    "english": "Porcelain Dark",
    "mode": "深色",
    "weights": null,
    "description": "炭黑面板與珊瑚朱紅，俐落而富有層次。",
    "tokens": {
      "canvas": "#17191B",
      "surface": "#25292C",
      "surface-alt": "#303539",
      "border": "#626A6C",
      "text": "#F8F4EE",
      "muted": "#C7C8C1",
      "nav": "#101214",
      "nav-text": "#F8F4EE",
      "primary": "#FF987F",
      "on-primary": "#321B16",
      "accent": "#FF8064",
      "accent-soft": "#40302C"
    }
  },
  {
    "id": "p15",
    "name": "群青檸黃",
    "english": "Ultramarine Light",
    "mode": "淺色",
    "weights": null,
    "description": "冷白、群青與檸黃，像運動計時器。",
    "tokens": {
      "canvas": "#F4F6FC",
      "surface": "#FFFFFF",
      "surface-alt": "#E8ECF8",
      "border": "#BAC4DA",
      "text": "#152650",
      "muted": "#4A5C7D",
      "nav": "#E4EAF8",
      "nav-text": "#152650",
      "primary": "#244BCB",
      "on-primary": "#FFFFFF",
      "accent": "#AEB929",
      "accent-soft": "#E7EDFF"
    }
  },
  {
    "id": "p16",
    "name": "深藍檸黃",
    "english": "Ultramarine Dark",
    "mode": "深色",
    "weights": null,
    "description": "深藍面板與明亮檸黃，清楚的策略感。",
    "tokens": {
      "canvas": "#11182B",
      "surface": "#202C45",
      "surface-alt": "#2C3A56",
      "border": "#60708B",
      "text": "#F4F7FA",
      "muted": "#C0CDDA",
      "nav": "#0C1220",
      "nav-text": "#F4F7FA",
      "primary": "#DDEB68",
      "on-primary": "#222A0D",
      "accent": "#9FB5FF",
      "accent-soft": "#343D35"
    }
  },
  {
    "id": "p17",
    "name": "泳池藍桃紅",
    "english": "Poolside Light",
    "mode": "淺色",
    "weights": null,
    "description": "明亮湖藍與桃紅，輕快的運動用品感。",
    "tokens": {
      "canvas": "#F6FAFA",
      "surface": "#FFFFFF",
      "surface-alt": "#E4F1F2",
      "border": "#AFCBCC",
      "text": "#132D31",
      "muted": "#466368",
      "nav": "#DEF0F1",
      "nav-text": "#132D31",
      "primary": "#006B7B",
      "on-primary": "#FFFFFF",
      "accent": "#D33075",
      "accent-soft": "#DCF1F2"
    }
  },
  {
    "id": "p18",
    "name": "墨黑水藍",
    "english": "Poolside Dark",
    "mode": "深色",
    "weights": null,
    "description": "墨黑搭配清亮水藍與少量桃紅。",
    "tokens": {
      "canvas": "#141D22",
      "surface": "#243238",
      "surface-alt": "#30454B",
      "border": "#5B7277",
      "text": "#F2F9F8",
      "muted": "#B9D0D0",
      "nav": "#0D161A",
      "nav-text": "#F2F9F8",
      "primary": "#62DDEC",
      "on-primary": "#102C30",
      "accent": "#F78BB8",
      "accent-soft": "#29454B"
    }
  },
  {
    "id": "p19",
    "name": "紫墨杏橙",
    "english": "Plum Light",
    "mode": "淺色",
    "weights": null,
    "description": "濃紫操作與杏橙點綴，親切的掌機氣質。",
    "tokens": {
      "canvas": "#FAF7FC",
      "surface": "#FFFFFF",
      "surface-alt": "#F0E9F5",
      "border": "#CDBBD7",
      "text": "#2D1938",
      "muted": "#685471",
      "nav": "#EDE1F3",
      "nav-text": "#2D1938",
      "primary": "#7229A5",
      "on-primary": "#FFFFFF",
      "accent": "#E09943",
      "accent-soft": "#F1E3F8"
    }
  },
  {
    "id": "p20",
    "name": "深李紫杏橙",
    "english": "Plum Dark",
    "mode": "深色",
    "weights": null,
    "description": "紫黑與杏橙，輕鬆而有個性的策略空間。",
    "tokens": {
      "canvas": "#21172C",
      "surface": "#352641",
      "surface-alt": "#463453",
      "border": "#74647E",
      "text": "#FCF5FC",
      "muted": "#D3C1DB",
      "nav": "#180F21",
      "nav-text": "#FCF5FC",
      "primary": "#F4B56A",
      "on-primary": "#352313",
      "accent": "#CDA7ED",
      "accent-soft": "#47332F"
    }
  },
  {
    "id": "p21",
    "name": "白灰亮橘",
    "english": "Signal Light",
    "mode": "淺色",
    "weights": null,
    "description": "白灰與訊號橘，清楚直接的運動器材介面。",
    "tokens": {
      "canvas": "#F7F8F9",
      "surface": "#FFFFFF",
      "surface-alt": "#ECEFF1",
      "border": "#BAC2C8",
      "text": "#1C252C",
      "muted": "#4C5B64",
      "nav": "#E5E9EC",
      "nav-text": "#1C252C",
      "primary": "#AA3E10",
      "on-primary": "#FFFFFF",
      "accent": "#C64A13",
      "accent-soft": "#FBE8DC"
    }
  },
  {
    "id": "p22",
    "name": "石墨亮橘",
    "english": "Signal Dark",
    "mode": "深色",
    "weights": null,
    "description": "近黑石墨與亮橘，清晰、有力量的控制介面。",
    "tokens": {
      "canvas": "#171A1D",
      "surface": "#282D31",
      "surface-alt": "#353C40",
      "border": "#657077",
      "text": "#F6F8F7",
      "muted": "#C2CFD0",
      "nav": "#101316",
      "nav-text": "#F6F8F7",
      "primary": "#FF934F",
      "on-primary": "#341A0C",
      "accent": "#FFC08F",
      "accent-soft": "#49362E"
    }
  },
  {
    "id": "p23",
    "name": "水晶航台",
    "english": "Crystal Deck",
    "mode": "淺色",
    "weights": null,
    "design": "glass",
    "description": "半透明玻璃、柔和水色背光、大圓角與膠囊控制。",
    "tokens": {
      "canvas": "#E6F1F6",
      "surface": "#FFFFFF",
      "surface-alt": "#E1EDF2",
      "border": "#A3BBC7",
      "text": "#102F41",
      "muted": "#405B6D",
      "nav": "#D9EAF1",
      "nav-text": "#173548",
      "primary": "#125C83",
      "on-primary": "#FFFFFF",
      "accent": "#168F9B",
      "accent-soft": "#DDEFF2"
    }
  },
  {
    "id": "p24",
    "name": "街機工作台",
    "english": "Arcade Bench",
    "mode": "淺色",
    "weights": null,
    "design": "arcade",
    "description": "奶油底與朱紅操作，粗墨邊、硬陰影與可按下的立體按鍵。",
    "tokens": {
      "canvas": "#F8F0DC",
      "surface": "#FFFCF2",
      "surface-alt": "#EEE2C8",
      "border": "#253137",
      "text": "#202C33",
      "muted": "#4F5D5C",
      "nav": "#F5C95C",
      "nav-text": "#202C33",
      "primary": "#B32C22",
      "on-primary": "#FFFFFF",
      "accent": "#166C8C",
      "accent-soft": "#FBE4CE"
    }
  },
  {
    "id": "p25",
    "name": "銀翼量測站",
    "english": "Silver Gauge",
    "mode": "淺色",
    "weights": null,
    "design": "gauge",
    "description": "銀白拉絲材質、分格儀表、標尺細節與精準方形控制。",
    "tokens": {
      "canvas": "#DFE6ED",
      "surface": "#F8FBFF",
      "surface-alt": "#E4EBF2",
      "border": "#93A4B4",
      "text": "#172B41",
      "muted": "#445A6F",
      "nav": "#D1DDE8",
      "nav-text": "#172B41",
      "primary": "#214CA8",
      "on-primary": "#FFFFFF",
      "accent": "#996100",
      "accent-soft": "#E3EBFA"
    }
  },
  {
    "id": "p26",
    "name": "任務卡匣",
    "english": "Quest Cartridge",
    "mode": "淺色",
    "weights": null,
    "design": "quest",
    "description": "紫色名牌、卡匣分頁、非對稱卡角，呈現策略遊戲選單。",
    "tokens": {
      "canvas": "#EEE9F8",
      "surface": "#FFFDF9",
      "surface-alt": "#E9E2F2",
      "border": "#A798B8",
      "text": "#30203F",
      "muted": "#655074",
      "nav": "#462E65",
      "nav-text": "#FCF7FF",
      "primary": "#66369B",
      "on-primary": "#FFFFFF",
      "accent": "#B34D19",
      "accent-soft": "#EDE1FA"
    }
  },
  {
    "id": "p27",
    "name": "稜鏡掌機",
    "english": "Prism Handheld",
    "mode": "淺色",
    "weights": null,
    "design": "prism",
    "description": "乳白機殼、細緻虹彩邊緣、圓形控制與浮起的色彩卡片。",
    "tokens": {
      "canvas": "#F1F0FA",
      "surface": "#FFFFFF",
      "surface-alt": "#E9E7F5",
      "border": "#B7AED0",
      "text": "#2A254C",
      "muted": "#5E5578",
      "nav": "#E5DEF5",
      "nav-text": "#2A254C",
      "primary": "#5636A7",
      "on-primary": "#FFFFFF",
      "accent": "#B42E71",
      "accent-soft": "#EDE5FB"
    }
  },
  {
    "id": "p28",
    "name": "黑曜玻璃",
    "english": "Obsidian Glass",
    "mode": "深色",
    "weights": null,
    "design": "obsidian",
    "description": "煙燻玻璃、暖琥珀邊光、圓弧面板與高亮操作。",
    "tokens": {
      "canvas": "#101921",
      "surface": "#202E38",
      "surface-alt": "#2B3D49",
      "border": "#657A87",
      "text": "#F3F7F7",
      "muted": "#B7C9D1",
      "nav": "#0A1119",
      "nav-text": "#F3F7F7",
      "primary": "#F4C35B",
      "on-primary": "#2C210D",
      "accent": "#8AD3D4",
      "accent-soft": "#303F43"
    }
  },
  {
    "id": "p29",
    "name": "像素戰術機",
    "english": "Pixel Tactics",
    "mode": "深色",
    "weights": null,
    "design": "pixel",
    "description": "清楚矩形框、四角定位、有限網格與階梯陰影，不犧牲中文字可讀性。",
    "tokens": {
      "canvas": "#090F24",
      "surface": "#14203A",
      "surface-alt": "#1E3150",
      "border": "#58748C",
      "text": "#F1F7FF",
      "muted": "#B9CDDF",
      "nav": "#080D1C",
      "nav-text": "#F1F7FF",
      "primary": "#69E1F1",
      "on-primary": "#102A34",
      "accent": "#F4CE65",
      "accent-soft": "#1B3447"
    }
  },
  {
    "id": "p30",
    "name": "遙測控制台",
    "english": "Telemetry Rig",
    "mode": "深色",
    "weights": null,
    "design": "telemetry",
    "description": "黑灰金屬、黃標控制、直角面板與獨立數值視窗。",
    "tokens": {
      "canvas": "#171A1C",
      "surface": "#272D30",
      "surface-alt": "#344046",
      "border": "#66747B",
      "text": "#F4F7F4",
      "muted": "#C0CECE",
      "nav": "#0D1215",
      "nav-text": "#F4F7F4",
      "primary": "#E8D95B",
      "on-primary": "#27250D",
      "accent": "#83C8D5",
      "accent-soft": "#343E39"
    }
  },
  {
    "id": "p31",
    "name": "星夜卡牌庫",
    "english": "Midnight Vault",
    "mode": "深色",
    "weights": null,
    "design": "vault",
    "description": "深紫分層卡牌、細金邊、切角名牌與沉穩的遊戲收藏感。",
    "tokens": {
      "canvas": "#181424",
      "surface": "#2D253E",
      "surface-alt": "#40334F",
      "border": "#82718F",
      "text": "#F9F3FF",
      "muted": "#D2C2E1",
      "nav": "#110D1C",
      "nav-text": "#F9F3FF",
      "primary": "#F0C988",
      "on-primary": "#332413",
      "accent": "#B9A9EF",
      "accent-soft": "#44354A"
    }
  },
  {
    "id": "p32",
    "name": "極光主機",
    "english": "Aurora Console",
    "mode": "深色",
    "weights": null,
    "design": "console",
    "description": "藍黑機殼、局部光帶、大圓角儀表與膠囊導覽。",
    "tokens": {
      "canvas": "#10172A",
      "surface": "#202E49",
      "surface-alt": "#2D405E",
      "border": "#627B9F",
      "text": "#F3F7FF",
      "muted": "#C1D1E8",
      "nav": "#0B1120",
      "nav-text": "#F3F7FF",
      "primary": "#A6DDF5",
      "on-primary": "#16304A",
      "accent": "#E4AADE",
      "accent-soft": "#2C3C57"
    }
  },
  {
    "id": "p33",
    "name": "黑綠主機",
    "english": "Emerald Console",
    "mode": "深色",
    "weights": null,
    "design": "emerald",
    "description": "近黑機殼、鮮綠按鍵、玻璃邊緣與局部綠色光帶，強調工具的清晰控制感。",
    "tokens": {
      "canvas": "#080F0C",
      "surface": "#17261F",
      "surface-alt": "#24392E",
      "border": "#527561",
      "text": "#F1FFF5",
      "muted": "#BBD3C3",
      "nav": "#060B08",
      "nav-text": "#F1FFF5",
      "primary": "#70F5A4",
      "on-primary": "#082714",
      "accent": "#B2ED77",
      "accent-soft": "#203D2C"
    }
  },
  {
    "id": "p34",
    "name": "淺綠工作台",
    "english": "Mint Studio",
    "mode": "淺色",
    "weights": null,
    "design": "mint",
    "description": "淺綠環境底、白色面板與深綠操作，圓潤玻璃機殼搭配俐落的深色文字。",
    "tokens": {
      "canvas": "#EAF8EC",
      "surface": "#FCFFFA",
      "surface-alt": "#DDF0DF",
      "border": "#96B99D",
      "text": "#163A24",
      "muted": "#42634B",
      "nav": "#D4EED9",
      "nav-text": "#163A24",
      "primary": "#17633A",
      "on-primary": "#FFFFFF",
      "accent": "#5C8934",
      "accent-soft": "#E0F3E1"
    }
  } ,
{
  "id": "p37",
  "name": "鮮草綠",
  "english": "Fresh Green",
  "mode": "深色",
  "weights": null,
  "design": "restrained",
  "description": "近黑基底與深灰卡片，鮮明操作色集中在記錄魚獲與選中標記。",
  "tokens": {
    "canvas": "#0B100E",
    "surface": "#1A221E",
    "surface-alt": "#202A24",
    "border": "#3B4840",
    "text": "#F2F5F3",
    "muted": "#B3BFB7",
    "nav": "#0B100E",
    "nav-text": "#B3BFB7",
    "primary": "#26E77D",
    "on-primary": "#0B100E",
    "accent": "#89F5B7",
    "accent-soft": "#1A221E"
  }
},
{
  "id": "p38",
  "name": "翡翠綠",
  "english": "Jade Green",
  "mode": "深色",
  "weights": null,
  "design": "restrained",
  "description": "近黑基底與深灰卡片，鮮明操作色集中在記錄魚獲與選中標記。",
  "tokens": {
    "canvas": "#0B100E",
    "surface": "#1A221E",
    "surface-alt": "#202A24",
    "border": "#3B4840",
    "text": "#F2F5F3",
    "muted": "#B3BFB7",
    "nav": "#0B100E",
    "nav-text": "#B3BFB7",
    "primary": "#00D6A0",
    "on-primary": "#0B100E",
    "accent": "#6AF0CB",
    "accent-soft": "#1A221E"
  }
},
{
  "id": "p39",
  "name": "萊姆綠",
  "english": "Lime Green",
  "mode": "深色",
  "weights": null,
  "design": "restrained",
  "description": "近黑基底與深灰卡片，鮮明操作色集中在記錄魚獲與選中標記。",
  "tokens": {
    "canvas": "#0B100E",
    "surface": "#1A221E",
    "surface-alt": "#202A24",
    "border": "#3B4840",
    "text": "#F2F5F3",
    "muted": "#B3BFB7",
    "nav": "#0B100E",
    "nav-text": "#B3BFB7",
    "primary": "#B4EC24",
    "on-primary": "#0B100E",
    "accent": "#D7FA82",
    "accent-soft": "#1A221E"
  }
},
{
  "id": "p40",
  "name": "電光藍",
  "english": "Electric Blue",
  "mode": "深色",
  "weights": null,
  "design": "restrained",
  "description": "近黑基底與深灰卡片，鮮明操作色集中在記錄魚獲與選中標記。",
  "tokens": {
    "canvas": "#0B100E",
    "surface": "#1A221E",
    "surface-alt": "#202A24",
    "border": "#3B4840",
    "text": "#F2F5F3",
    "muted": "#B3BFB7",
    "nav": "#0B100E",
    "nav-text": "#B3BFB7",
    "primary": "#509BFF",
    "on-primary": "#0B100E",
    "accent": "#98C6FF",
    "accent-soft": "#1A221E"
  }
},
{
  "id": "p41",
  "name": "冰川青",
  "english": "Glacier Cyan",
  "mode": "深色",
  "weights": null,
  "design": "restrained",
  "description": "近黑基底與深灰卡片，鮮明操作色集中在記錄魚獲與選中標記。",
  "tokens": {
    "canvas": "#0B100E",
    "surface": "#1A221E",
    "surface-alt": "#202A24",
    "border": "#3B4840",
    "text": "#F2F5F3",
    "muted": "#B3BFB7",
    "nav": "#0B100E",
    "nav-text": "#B3BFB7",
    "primary": "#16D5EF",
    "on-primary": "#0B100E",
    "accent": "#85EDFA",
    "accent-soft": "#1A221E"
  }
}
];

// 將完整色彩角色套到頁面；不重新建立表單或更動示意資料。
function applyPalette(id) {
  const palette = palettes.find(item => item.id === id) || palettes[0];
  const root = document.documentElement;
  root.dataset.palette = palette.id;
  root.dataset.design = palette.design || "flat";
  root.dataset.mode = palette.mode === '深色' ? 'dark' : 'light';
  root.style.colorScheme = root.dataset.mode;
  Object.entries(palette.tokens).forEach(([key, value]) => root.style.setProperty(`--${key}`, value));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = palette.tokens.canvas;
  return palette;
}
if (document.documentElement.dataset.palette) applyPalette(document.documentElement.dataset.palette);
