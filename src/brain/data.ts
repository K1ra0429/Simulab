export interface RegionInfo {
  id: number;
  key: string;
  name: string;
  latin: string;
  color: string;
  short: string;
  text: string;
  facts: string[];
}

export const REGIONS: RegionInfo[] = [
  {
    id: 0,
    key: "frontal",
    name: "Лобная доля",
    latin: "Lobus frontalis",
    color: "#ff7a66",
    short: "Решения · речь · движение",
    text: "Самая крупная доля: планирование, самоконтроль, принятие решений и произвольные движения. Здесь же находится моторная зона речи (зона Брока).",
    facts: ["≈ 1/3 коры", "Созревает до ~25 лет"],
  },
  {
    id: 1,
    key: "parietal",
    name: "Теменная доля",
    latin: "Lobus parietalis",
    color: "#ffb454",
    short: "Осязание · пространство",
    text: "Объединяет сигналы от органов чувств в единую карту тела и пространства: осязание, положение конечностей, внимание и счёт.",
    facts: ["Соматосенсорная кора", "Карта тела"],
  },
  {
    id: 2,
    key: "temporal",
    name: "Височная доля",
    latin: "Lobus temporalis",
    color: "#b59cff",
    short: "Слух · память · язык",
    text: "Отвечает за слух, понимание речи (зона Вернике), распознавание лиц и формирование долговременной памяти через гиппокамп.",
    facts: ["Гиппокамп внутри", "Слуховая кора"],
  },
  {
    id: 3,
    key: "occipital",
    name: "Затылочная доля",
    latin: "Lobus occipitalis",
    color: "#5eead4",
    short: "Зрение · цвет · форма",
    text: "Зрительная кора: первичная обработка света, контуров, цвета и движения. Самая задняя и компактная доля коры.",
    facts: ["Зрительная кора V1", "Задний полюс"],
  },
  {
    id: 4,
    key: "cerebellum",
    name: "Мозжечок",
    latin: "Cerebellum",
    color: "#ff6fa8",
    short: "Баланс · координация",
    text: "«Малый мозг»: тонкая настройка движений, равновесие и моторное обучение. Содержит больше половины всех нейронов мозга.",
    facts: ["≈ 80% нейронов", "10% объёма"],
  },
  {
    id: 5,
    key: "stem",
    name: "Ствол мозга",
    latin: "Truncus encephali",
    color: "#7dd3fc",
    short: "Дыхание · пульс · сон",
    text: "Средний мозг, мост и продолговатый мозг. Управляет дыханием, сердцебиением, циклом сна и связывает мозг со спинным мозгом.",
    facts: ["Жизненно важные центры", "Связь со спинным"],
  },
];

export interface ViewPreset {
  label: string;
  short: string;
  yaw: number; // degrees
  pitch: number; // degrees
  top?: boolean;
}

export const VIEWS: ViewPreset[] = [
  { label: "Спереди", short: "Фронт", yaw: 0, pitch: 0 },
  { label: "Спереди · ¾ слева", short: "¾ Л", yaw: -40, pitch: 6 },
  { label: "Слева", short: "Лево", yaw: -90, pitch: 0 },
  { label: "Сзади · ¾ слева", short: "Зад ¾ Л", yaw: -140, pitch: 6 },
  { label: "Сзади", short: "Тыл", yaw: 180, pitch: 0 },
  { label: "Сзади · ¾ справа", short: "Зад ¾ П", yaw: 140, pitch: 6 },
  { label: "Справа", short: "Право", yaw: 90, pitch: 0 },
  { label: "Спереди · ¾ справа", short: "¾ П", yaw: 40, pitch: 6 },
  { label: "Сверху", short: "Верх", yaw: 180, pitch: 90 },
  { label: "Снизу", short: "Низ", yaw: 0, pitch: -90 },
];
