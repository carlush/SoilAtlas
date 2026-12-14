import type { CropRotationEntry, SoilSample } from '@/types/soil';

export type CropFamily =
  | 'Паслёновые'
  | 'Крестоцветные'
  | 'Бобовые'
  | 'Злаковые'
  | 'Тыквенные'
  | 'Зонтичные'
  | 'Луковые'
  | 'Маревые'
  | 'Гречишные'
  | 'Астровые'
  | 'Розоцветные'
  | 'Водолистниковые';

export type CropRotationCategory =
  | 'Овощи'
  | 'Зерновые'
  | 'Бобовые'
  | 'Технические и бахчевые'
  | 'Сидераты';

export interface RotationCropSpec {
  key: string;
  name: string;
  family: CropFamily;
  category: CropRotationCategory;
  isGreenManure?: boolean;
  optimalPh: [number, number];
  minHumusPct: number;
  nutrientDemand: 'high' | 'medium' | 'low' | 'enricher';
  returnIntervalYears: number;
  goodPredecessors: string[];
  neutralPredecessors: string[];
  forbiddenPredecessors: string[];
  benefitNote: string;
}

export const CROP_ROTATION_LIST: RotationCropSpec[] = [
  {
    key: 'potato',
    name: 'Картофель',
    family: 'Паслёновые',
    category: 'Овощи',
    optimalPh: [5.2, 6.2],
    minHumusPct: 3.0,
    nutrientDemand: 'high',
    returnIntervalYears: 4,
    goodPredecessors: ['winter_rye', 'oat', 'pea', 'lupine', 'white_mustard', 'phacelia', 'cabbage', 'cucumber', 'vetch_oat', 'clover'],
    neutralPredecessors: ['beet', 'carrot', 'onion', 'garlic', 'corn', 'winter_wheat', 'spring_barley', 'oil_radish'],
    forbiddenPredecessors: ['potato', 'tomato', 'pepper', 'strawberry'],
    benefitNote: 'Рыхлит пахотный слой при окучивании; предпочитает слабокислую реакцию и хороший фон калия.',
  },
  {
    key: 'tomato',
    name: 'Томат',
    family: 'Паслёновые',
    category: 'Овощи',
    optimalPh: [5.8, 6.7],
    minHumusPct: 3.5,
    nutrientDemand: 'high',
    returnIntervalYears: 4,
    goodPredecessors: ['cabbage', 'cucumber', 'pumpkin', 'onion', 'garlic', 'carrot', 'pea', 'phacelia', 'white_mustard', 'clover'],
    neutralPredecessors: ['beet', 'dill', 'lettuce', 'corn', 'winter_wheat', 'buckwheat'],
    forbiddenPredecessors: ['potato', 'tomato', 'pepper'],
    benefitNote: 'Никогда не сажается после паслёновых из-за общих фитофтороза, фузариоза и нематод.',
  },
  {
    key: 'pepper',
    name: 'Перец и баклажан',
    family: 'Паслёновые',
    category: 'Овощи',
    optimalPh: [6.0, 7.0],
    minHumusPct: 4.0,
    nutrientDemand: 'high',
    returnIntervalYears: 4,
    goodPredecessors: ['cucumber', 'pumpkin', 'cabbage', 'onion', 'garlic', 'pea', 'phacelia', 'vetch_oat'],
    neutralPredecessors: ['carrot', 'beet', 'dill', 'lettuce'],
    forbiddenPredecessors: ['potato', 'tomato', 'pepper'],
    benefitNote: 'Теплолюбивые паслёновые с высокими требованиями к рыхлой гумусной почве без кислотности.',
  },
  {
    key: 'cabbage',
    name: 'Капуста белокочанная',
    family: 'Крестоцветные',
    category: 'Овощи',
    optimalPh: [6.2, 7.2],
    minHumusPct: 4.0,
    nutrientDemand: 'high',
    returnIntervalYears: 4,
    goodPredecessors: ['potato', 'pea', 'clover', 'cucumber', 'onion', 'garlic', 'winter_wheat', 'vetch_oat', 'phacelia'],
    neutralPredecessors: ['carrot', 'tomato', 'corn', 'beet', 'oat'],
    forbiddenPredecessors: ['cabbage', 'radish', 'white_mustard', 'oil_radish', 'rape'],
    benefitNote: 'Чувствительна к киле крестоцветных; требует нейтрального pH и высокого запаса азота.',
  },
  {
    key: 'radish',
    name: 'Редис и редька',
    family: 'Крестоцветные',
    category: 'Овощи',
    optimalPh: [6.0, 7.0],
    minHumusPct: 2.5,
    nutrientDemand: 'low',
    returnIntervalYears: 3,
    goodPredecessors: ['potato', 'tomato', 'cucumber', 'onion', 'garlic', 'pea'],
    neutralPredecessors: ['carrot', 'beet', 'strawberry', 'dill', 'phacelia'],
    forbiddenPredecessors: ['cabbage', 'radish', 'white_mustard', 'oil_radish', 'rape'],
    benefitNote: 'Быстрая культура-уплотнитель; нельзя чередовать с другими крестоцветными (общая крестоцветная блошка и кила).',
  },
  {
    key: 'winter_wheat',
    name: 'Пшеница озимая',
    family: 'Злаковые',
    category: 'Зерновые',
    optimalPh: [6.0, 7.3],
    minHumusPct: 3.5,
    nutrientDemand: 'high',
    returnIntervalYears: 2,
    goodPredecessors: ['pea', 'soybean', 'clover', 'alfalfa', 'vetch_oat', 'lupine', 'potato', 'rape', 'white_mustard'],
    neutralPredecessors: ['corn', 'buckwheat', 'sunflower', 'cabbage'],
    forbiddenPredecessors: ['winter_wheat', 'spring_barley', 'winter_rye', 'oat'],
    benefitNote: 'Максимальную клейковину даёт по бобовым и чёрному/сидеральному пару.',
  },
  {
    key: 'spring_barley',
    name: 'Ячмень яровой',
    family: 'Злаковые',
    category: 'Зерновые',
    optimalPh: [6.0, 7.5],
    minHumusPct: 3.0,
    nutrientDemand: 'medium',
    returnIntervalYears: 2,
    goodPredecessors: ['potato', 'beet', 'corn', 'pea', 'soybean', 'lupine', 'clover'],
    neutralPredecessors: ['sunflower', 'cabbage', 'white_mustard', 'phacelia'],
    forbiddenPredecessors: ['winter_wheat', 'spring_barley', 'winter_rye'],
    benefitNote: 'Хорошо использует последействие органики под пропашные культуры; требователен к pH > 6.0.',
  },
  {
    key: 'oat',
    name: 'Овёс',
    family: 'Злаковые',
    category: 'Зерновые',
    optimalPh: [5.2, 6.5],
    minHumusPct: 2.2,
    nutrientDemand: 'low',
    returnIntervalYears: 2,
    goodPredecessors: ['potato', 'corn', 'beet', 'pea', 'lupine', 'white_mustard', 'winter_rye'],
    neutralPredecessors: ['winter_wheat', 'cabbage', 'sunflower', 'buckwheat'],
    forbiddenPredecessors: ['oat'],
    benefitNote: 'Санитарный злак: подавляет корневые гнили зерновых и хорошо мирится с умеренно кислой почвой.',
  },
  {
    key: 'winter_rye',
    name: 'Рожь озимая (зерно/сидерат)',
    family: 'Злаковые',
    category: 'Зерновые',
    isGreenManure: true,
    optimalPh: [5.3, 6.6],
    minHumusPct: 2.0,
    nutrientDemand: 'low',
    returnIntervalYears: 2,
    goodPredecessors: ['potato', 'pea', 'clover', 'lupine', 'corn', 'vetch_oat', 'buckwheat'],
    neutralPredecessors: ['cabbage', 'onion', 'sunflower', 'white_mustard'],
    forbiddenPredecessors: ['winter_rye', 'winter_wheat'],
    benefitNote: 'Мощные корни вытесняют пырей и проволочника, защищают склон от водной эрозии.',
  },
  {
    key: 'corn',
    name: 'Кукуруза',
    family: 'Злаковые',
    category: 'Зерновые',
    optimalPh: [5.8, 7.2],
    minHumusPct: 3.0,
    nutrientDemand: 'high',
    returnIntervalYears: 2,
    goodPredecessors: ['winter_wheat', 'spring_barley', 'pea', 'soybean', 'clover', 'potato', 'vetch_oat'],
    neutralPredecessors: ['corn', 'cabbage', 'pumpkin', 'white_mustard'],
    forbiddenPredecessors: ['sunflower'],
    benefitNote: 'Очищает участок от многих двудольных сорняков; нуждается в высоком запасе азота и цинка.',
  },
  {
    key: 'cucumber',
    name: 'Огурец и кабачок',
    family: 'Тыквенные',
    category: 'Овощи',
    optimalPh: [6.2, 7.0],
    minHumusPct: 4.5,
    nutrientDemand: 'high',
    returnIntervalYears: 4,
    goodPredecessors: ['cabbage', 'pea', 'onion', 'garlic', 'potato', 'clover', 'phacelia', 'vetch_oat'],
    neutralPredecessors: ['tomato', 'beet', 'corn', 'dill', 'lettuce'],
    forbiddenPredecessors: ['cucumber', 'pumpkin'],
    benefitNote: 'Очень отзывчив на свежую органику (перегной, сидераты); не повторяется после тыквенных.',
  },
  {
    key: 'pumpkin',
    name: 'Тыква и патиссон',
    family: 'Тыквенные',
    category: 'Технические и бахчевые',
    optimalPh: [6.0, 7.2],
    minHumusPct: 3.5,
    nutrientDemand: 'high',
    returnIntervalYears: 4,
    goodPredecessors: ['potato', 'cabbage', 'pea', 'onion', 'clover', 'winter_wheat', 'phacelia'],
    neutralPredecessors: ['tomato', 'carrot', 'beet', 'corn'],
    forbiddenPredecessors: ['cucumber', 'pumpkin'],
    benefitNote: 'Сомкнутый листовой полог эффективно подавляет сорняки и предохраняет почву от пересыхания.',
  },
  {
    key: 'carrot',
    name: 'Морковь',
    family: 'Зонтичные',
    category: 'Овощи',
    optimalPh: [5.6, 6.8],
    minHumusPct: 3.0,
    nutrientDemand: 'medium',
    returnIntervalYears: 4,
    goodPredecessors: ['potato', 'tomato', 'cabbage', 'onion', 'garlic', 'cucumber', 'pea', 'winter_wheat'],
    neutralPredecessors: ['beet', 'lettuce', 'radish', 'phacelia', 'white_mustard'],
    forbiddenPredecessors: ['carrot', 'dill'],
    benefitNote: 'Предпочитает рыхлый суглинок или супесь без свежего навоза (на второй год после органики).',
  },
  {
    key: 'dill',
    name: 'Укроп, петрушка, сельдерей',
    family: 'Зонтичные',
    category: 'Овощи',
    optimalPh: [6.0, 7.0],
    minHumusPct: 3.0,
    nutrientDemand: 'low',
    returnIntervalYears: 3,
    goodPredecessors: ['cucumber', 'cabbage', 'potato', 'tomato', 'onion', 'garlic'],
    neutralPredecessors: ['beet', 'lettuce', 'pea', 'phacelia'],
    forbiddenPredecessors: ['carrot', 'dill'],
    benefitNote: 'Привлекает энтомофагов (полезных насекомых), но разделяет вредителей с морковью.',
  },
  {
    key: 'beet',
    name: 'Свёкла столовая / сахарная',
    family: 'Маревые',
    category: 'Овощи',
    optimalPh: [6.3, 7.5],
    minHumusPct: 3.5,
    nutrientDemand: 'high',
    returnIntervalYears: 4,
    goodPredecessors: ['potato', 'cucumber', 'tomato', 'onion', 'garlic', 'winter_wheat', 'pea', 'clover'],
    neutralPredecessors: ['cabbage', 'carrot', 'corn', 'white_mustard'],
    forbiddenPredecessors: ['beet', 'lettuce'],
    benefitNote: 'Плохо переносит кислые почвы (< 5.8); требует бора и высокой окультуренности.',
  },
  {
    key: 'onion',
    name: 'Лук репчатый',
    family: 'Луковые',
    category: 'Овощи',
    optimalPh: [6.2, 7.0],
    minHumusPct: 3.5,
    nutrientDemand: 'medium',
    returnIntervalYears: 4,
    goodPredecessors: ['cucumber', 'cabbage', 'pumpkin', 'potato', 'tomato', 'pea', 'phacelia', 'vetch_oat'],
    neutralPredecessors: ['carrot', 'beet', 'radish', 'winter_wheat'],
    forbiddenPredecessors: ['onion', 'garlic'],
    benefitNote: 'Отличный фитосанитар для других культур, но подвержен луковой мухе и шейковой гнили при загущении.',
  },
  {
    key: 'garlic',
    name: 'Чеснок',
    family: 'Луковые',
    category: 'Овощи',
    optimalPh: [6.2, 7.2],
    minHumusPct: 3.5,
    nutrientDemand: 'medium',
    returnIntervalYears: 4,
    goodPredecessors: ['cucumber', 'pumpkin', 'cabbage', 'pea', 'phacelia', 'white_mustard', 'vetch_oat'],
    neutralPredecessors: ['tomato', 'strawberry', 'beet', 'winter_wheat'],
    forbiddenPredecessors: ['onion', 'garlic', 'potato'],
    benefitNote: 'Фитонциды снижают риск грибковых инфекций, поэтому после чеснока отлично растёт земляника и томат.',
  },
  {
    key: 'pea',
    name: 'Горох и фасоль',
    family: 'Бобовые',
    category: 'Бобовые',
    optimalPh: [6.0, 7.0],
    minHumusPct: 2.5,
    nutrientDemand: 'enricher',
    returnIntervalYears: 4,
    goodPredecessors: ['potato', 'cucumber', 'cabbage', 'tomato', 'winter_wheat', 'spring_barley', 'corn'],
    neutralPredecessors: ['carrot', 'beet', 'onion', 'garlic', 'buckwheat'],
    forbiddenPredecessors: ['pea', 'soybean', 'clover', 'alfalfa', 'lupine', 'vetch_oat'],
    benefitNote: 'Фиксирует атмосферный азот (до 50–80 кг/га эквивалента), идеальный предшественник почти для всех овощей.',
  },
  {
    key: 'soybean',
    name: 'Соя',
    family: 'Бобовые',
    category: 'Бобовые',
    optimalPh: [6.0, 7.0],
    minHumusPct: 3.0,
    nutrientDemand: 'enricher',
    returnIntervalYears: 4,
    goodPredecessors: ['winter_wheat', 'spring_barley', 'corn', 'potato', 'oat'],
    neutralPredecessors: ['beet', 'cabbage', 'buckwheat'],
    forbiddenPredecessors: ['pea', 'soybean', 'clover', 'alfalfa', 'sunflower', 'lupine'],
    benefitNote: 'Оставляет после себя 40–70 кг/га доступного азота; чувствительна к белой гнили при чередовании с подсолнечником.',
  },
  {
    key: 'alfalfa',
    name: 'Люцерна',
    family: 'Бобовые',
    category: 'Бобовые',
    optimalPh: [6.5, 7.8],
    minHumusPct: 2.5,
    nutrientDemand: 'enricher',
    returnIntervalYears: 5,
    goodPredecessors: ['winter_wheat', 'spring_barley', 'corn', 'potato', 'beet'],
    neutralPredecessors: ['oat', 'winter_rye', 'cucumber'],
    forbiddenPredecessors: ['alfalfa', 'clover', 'pea', 'soybean'],
    benefitNote: 'Глубокая корневая система структурирует уплотнённый горизонт B и резко снижает эрозию.',
  },
  {
    key: 'clover',
    name: 'Клевер луговой',
    family: 'Бобовые',
    category: 'Бобовые',
    isGreenManure: true,
    optimalPh: [5.8, 6.8],
    minHumusPct: 2.2,
    nutrientDemand: 'enricher',
    returnIntervalYears: 4,
    goodPredecessors: ['winter_wheat', 'oat', 'spring_barley', 'potato', 'corn'],
    neutralPredecessors: ['cabbage', 'cucumber', 'carrot', 'buckwheat'],
    forbiddenPredecessors: ['clover', 'alfalfa', 'pea', 'soybean', 'lupine'],
    benefitNote: 'Восстанавливает зернистую структуру и накапливает органический азот и гумус.',
  },
  {
    key: 'sunflower',
    name: 'Подсолнечник',
    family: 'Астровые',
    category: 'Технические и бахчевые',
    optimalPh: [6.0, 7.2],
    minHumusPct: 3.5,
    nutrientDemand: 'high',
    returnIntervalYears: 7,
    goodPredecessors: ['winter_wheat', 'spring_barley', 'corn', 'oat'],
    neutralPredecessors: ['potato', 'cabbage'],
    forbiddenPredecessors: ['sunflower', 'soybean', 'pea', 'rape'],
    benefitNote: 'Очень сильно иссушает и выносит калий с глубоких горизонтов; требует 6–7 лет перерыва против заразихи.',
  },
  {
    key: 'strawberry',
    name: 'Земляника садовая',
    family: 'Розоцветные',
    category: 'Овощи',
    optimalPh: [5.3, 6.4],
    minHumusPct: 3.5,
    nutrientDemand: 'high',
    returnIntervalYears: 5,
    goodPredecessors: ['garlic', 'onion', 'pea', 'white_mustard', 'phacelia', 'carrot', 'radish', 'vetch_oat'],
    neutralPredecessors: ['beet', 'dill', 'lettuce'],
    forbiddenPredecessors: ['strawberry', 'potato', 'tomato', 'pepper', 'cucumber'],
    benefitNote: 'После паслёновых страдает от вертициллёзного увядания; лучшие предшественники — лук, чеснок и сидераты.',
  },
  {
    key: 'lettuce',
    name: 'Салат, шпинат, зелень',
    family: 'Астровые',
    category: 'Овощи',
    optimalPh: [6.0, 7.0],
    minHumusPct: 2.8,
    nutrientDemand: 'low',
    returnIntervalYears: 2,
    goodPredecessors: ['potato', 'cucumber', 'cabbage', 'tomato', 'onion', 'pea'],
    neutralPredecessors: ['carrot', 'dill', 'radish', 'phacelia'],
    forbiddenPredecessors: ['lettuce', 'sunflower', 'beet'],
    benefitNote: 'Короткий срок вегетации — хорошо заполняет «окна» между основными овощными культурами.',
  },
  {
    key: 'buckwheat',
    name: 'Гречиха (крупяная и сидерат)',
    family: 'Гречишные',
    category: 'Зерновые',
    isGreenManure: true,
    optimalPh: [5.2, 6.5],
    minHumusPct: 2.0,
    nutrientDemand: 'low',
    returnIntervalYears: 3,
    goodPredecessors: ['potato', 'pea', 'corn', 'beet', 'clover', 'winter_wheat'],
    neutralPredecessors: ['cabbage', 'carrot', 'onion'],
    forbiddenPredecessors: ['buckwheat'],
    benefitNote: 'Корневые выделения мобилизуют труднодоступные фосфаты и подавляют пырей ползучий.',
  },
  {
    key: 'white_mustard',
    name: 'Горчица белая',
    family: 'Крестоцветные',
    category: 'Сидераты',
    isGreenManure: true,
    optimalPh: [5.5, 7.5],
    minHumusPct: 1.5,
    nutrientDemand: 'enricher',
    returnIntervalYears: 2,
    goodPredecessors: ['potato', 'tomato', 'winter_wheat', 'spring_barley', 'onion', 'garlic', 'strawberry', 'pea'],
    neutralPredecessors: ['corn', 'carrot', 'beet', 'cucumber'],
    forbiddenPredecessors: ['cabbage', 'radish', 'white_mustard', 'oil_radish', 'rape'],
    benefitNote: 'Быстро наращивает зелёную массу, очищает почву от парши и проволочника, но запрещена перед капустой.',
  },
  {
    key: 'phacelia',
    name: 'Фацелия',
    family: 'Водолистниковые',
    category: 'Сидераты',
    isGreenManure: true,
    optimalPh: [5.5, 7.5],
    minHumusPct: 1.5,
    nutrientDemand: 'enricher',
    returnIntervalYears: 1,
    goodPredecessors: ['potato', 'tomato', 'cabbage', 'cucumber', 'carrot', 'beet', 'onion', 'garlic', 'strawberry', 'pea'],
    neutralPredecessors: ['winter_wheat', 'spring_barley', 'corn'],
    forbiddenPredecessors: [],
    benefitNote: 'Универсальный сидерат без общих вредителей с овощами: подходит даже между крестоцветными и паслёновыми.',
  },
  {
    key: 'lupine',
    name: 'Люпин однолетний',
    family: 'Бобовые',
    category: 'Сидераты',
    isGreenManure: true,
    optimalPh: [4.5, 6.2],
    minHumusPct: 1.5,
    nutrientDemand: 'enricher',
    returnIntervalYears: 3,
    goodPredecessors: ['winter_wheat', 'winter_rye', 'potato', 'oat', 'spring_barley', 'strawberry'],
    neutralPredecessors: ['corn', 'buckwheat', 'cucumber'],
    forbiddenPredecessors: ['lupine', 'pea', 'soybean', 'clover', 'alfalfa'],
    benefitNote: 'Алкалоидный санитар для кислых и бедных почв: связывает азот и поднимает фосфор из глубины.',
  },
  {
    key: 'vetch_oat',
    name: 'Вико-овсяная смесь',
    family: 'Бобовые',
    category: 'Сидераты',
    isGreenManure: true,
    optimalPh: [5.5, 7.0],
    minHumusPct: 1.8,
    nutrientDemand: 'enricher',
    returnIntervalYears: 2,
    goodPredecessors: ['potato', 'tomato', 'cabbage', 'cucumber', 'onion', 'garlic', 'winter_wheat', 'strawberry'],
    neutralPredecessors: ['carrot', 'beet', 'corn'],
    forbiddenPredecessors: ['pea', 'soybean', 'vetch_oat'],
    benefitNote: 'Сбалансированная по азоту и клетчатке смесь: рыхлит глину, обогащает органикой и глушит сорняки.',
  },
  {
    key: 'oil_radish',
    name: 'Редька масличная',
    family: 'Крестоцветные',
    category: 'Сидераты',
    isGreenManure: true,
    optimalPh: [5.5, 7.2],
    minHumusPct: 1.5,
    nutrientDemand: 'enricher',
    returnIntervalYears: 2,
    goodPredecessors: ['potato', 'winter_wheat', 'tomato', 'cucumber', 'onion', 'corn', 'pea'],
    neutralPredecessors: ['carrot', 'beet', 'strawberry'],
    forbiddenPredecessors: ['cabbage', 'radish', 'white_mustard', 'oil_radish', 'rape'],
    benefitNote: 'Стержневой корень пробивает плужную подошву и дренирует тяжёлые суглинки.',
  },
  {
    key: 'rape',
    name: 'Рапс яровой / озимый',
    family: 'Крестоцветные',
    category: 'Сидераты',
    isGreenManure: true,
    optimalPh: [6.0, 7.2],
    minHumusPct: 2.5,
    nutrientDemand: 'enricher',
    returnIntervalYears: 4,
    goodPredecessors: ['winter_wheat', 'spring_barley', 'pea', 'clover', 'oat'],
    neutralPredecessors: ['corn', 'potato', 'buckwheat'],
    forbiddenPredecessors: ['cabbage', 'radish', 'white_mustard', 'oil_radish', 'rape', 'sunflower'],
    benefitNote: 'Мощный сидерат-структуратор перед зерновыми; нельзя в одном звене с капустой и подсолнечником.',
  },
];

export const CROP_ROTATION_BY_KEY: Record<string, RotationCropSpec> = Object.fromEntries(
  CROP_ROTATION_LIST.map((crop) => [crop.key, crop]),
);

export function resolveCropByKeyOrName(
  cropKey: string,
  cropName?: string,
): RotationCropSpec | undefined {
  if (CROP_ROTATION_BY_KEY[cropKey]) {
    return CROP_ROTATION_BY_KEY[cropKey];
  }
  const normalized = (cropName || cropKey).trim().toLowerCase();
  return CROP_ROTATION_LIST.find(
    (c) =>
      c.key.toLowerCase() === normalized ||
      c.name.toLowerCase() === normalized ||
      c.name.toLowerCase().includes(normalized),
  );
}

const SEASON_ORDER: Record<CropRotationEntry['season'], number> = {
  spring: 1,
  full: 2,
  summer: 3,
  autumn: 4,
};

export function sortRotationEntriesDesc(
  entries: CropRotationEntry[],
): CropRotationEntry[] {
  return [...entries].sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    const sDiff = (SEASON_ORDER[b.season] ?? 0) - (SEASON_ORDER[a.season] ?? 0);
    if (sDiff !== 0) return sDiff;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

function scopeEntriesByZone(
  history: CropRotationEntry[],
  targetZone?: string,
): CropRotationEntry[] {
  const cleanZone = targetZone?.trim().toLowerCase();
  if (!cleanZone) {
    return sortRotationEntriesDesc(history);
  }
  const matching = history.filter(
    (item) => (item.zoneLabel ?? '').trim().toLowerCase() === cleanZone,
  );
  return sortRotationEntriesDesc(matching.length > 0 ? matching : history);
}

export interface RotationCompatibilityResult {
  crop: RotationCropSpec;
  status: 'ok' | 'warn' | 'forbidden';
  score: number;
  headline: string;
  reasons: string[];
  predecessorStatus: 'good' | 'neutral' | 'forbidden' | 'none';
  latestEntry?: CropRotationEntry;
  violatedReturn?: {
    entry: CropRotationEntry;
    yearsAgo: number;
    requiredYears: number;
  };
  phMatch: 'optimal' | 'tolerable' | 'mismatch';
  humusMatch: 'good' | 'low';
}

export function evaluateRotationCompatibility(
  targetCropKey: string,
  history: CropRotationEntry[],
  targetYear: number = new Date().getFullYear() + 1,
  targetZone?: string,
  soilSample?: SoilSample | null,
): RotationCompatibilityResult | null {
  const crop = resolveCropByKeyOrName(targetCropKey);
  if (!crop) return null;

  const scoped = scopeEntriesByZone(history, targetZone).filter(
    (item) => item.year < targetYear || item.year <= targetYear - 1,
  );
  const effectiveHistory =
    scoped.length > 0 ? scoped : scopeEntriesByZone(history, targetZone);
  const latestEntry = effectiveHistory[0];

  const reasons: string[] = [];
  let score = 70;
  let status: RotationCompatibilityResult['status'] = 'ok';
  let predecessorStatus: RotationCompatibilityResult['predecessorStatus'] = 'none';
  let violatedReturn: RotationCompatibilityResult['violatedReturn'];

  // 1. Check return interval for exact crop OR forbidden same-family monoculture
  const priorSameCrop = effectiveHistory.find((item) => {
    const spec = resolveCropByKeyOrName(item.cropKey, item.cropName);
    return spec?.key === crop.key;
  });
  if (priorSameCrop) {
    const yearsAgo = Math.max(0, targetYear - priorSameCrop.year);
    if (yearsAgo < crop.returnIntervalYears) {
      violatedReturn = {
        entry: priorSameCrop,
        yearsAgo,
        requiredYears: crop.returnIntervalYears,
      };
      status = 'forbidden';
      score -= 55;
      reasons.push(
        `Нарушен интервал возврата: культура «${crop.name}» уже росла здесь ${priorSameCrop.year} г. (${yearsAgo} г. назад), требуется перерыв от ${crop.returnIntervalYears} лет.`,
      );
    } else {
      score += 8;
      reasons.push(
        `Интервал возврата соблюдён (прошло ${yearsAgo} г. при норме от ${crop.returnIntervalYears} лет).`,
      );
    }
  }

  // 2. Check immediate predecessor compatibility
  if (latestEntry) {
    const prevSpec = resolveCropByKeyOrName(latestEntry.cropKey, latestEntry.cropName);
    const prevName = prevSpec?.name ?? latestEntry.cropName;

    if (prevSpec && crop.forbiddenPredecessors.includes(prevSpec.key)) {
      predecessorStatus = 'forbidden';
      status = 'forbidden';
      score -= 48;
      const familyNote =
        prevSpec.family === crop.family
          ? `одно семейство (${crop.family}) — риск накопления общих болезней и вредителей`
          : 'несовместимые предшественники';
      reasons.push(
        `Нежелательный предшественник (${latestEntry.year} г.): «${prevName}» → «${crop.name}» (${familyNote}).`,
      );
    } else if (prevSpec && prevSpec.family === crop.family) {
      predecessorStatus = 'forbidden';
      if (status !== 'forbidden') status = 'warn';
      score -= 32;
      reasons.push(
        `Повтор семейства ${crop.family} после «${prevName}» (${latestEntry.year} г.) — повышается риск почвоутомления.`,
      );
    } else if (prevSpec && crop.goodPredecessors.includes(prevSpec.key)) {
      predecessorStatus = 'good';
      score += 24;
      reasons.push(
        `Отличный предшественник: после «${prevName}» (${latestEntry.year} г.) почва хорошо подходит для «${crop.name}».`,
      );
    } else if (prevSpec && crop.neutralPredecessors.includes(prevSpec.key)) {
      predecessorStatus = 'neutral';
      score += 4;
      reasons.push(
        `Допустимый предшественник: «${prevName}» (${latestEntry.year} г.) — при базовой заправке удобрениями.`,
      );
    } else {
      predecessorStatus = 'neutral';
      reasons.push(`Последняя запись: «${prevName}» (${latestEntry.year} г.).`);
    }
  } else {
    reasons.push('История посадок пуста — оценка выполнена по агрохимическим нормам культуры.');
  }

  // 3. Soil reaction (pH) check
  let phMatch: RotationCompatibilityResult['phMatch'] = 'optimal';
  if (soilSample) {
    const ph = soilSample.ph;
    const [minPh, maxPh] = crop.optimalPh;
    if (ph >= minPh && ph <= maxPh) {
      phMatch = 'optimal';
      score += 12;
      reasons.push(
        `pH последней пробы (${ph.toFixed(1)}) точно в оптимуме (${minPh.toFixed(1)}–${maxPh.toFixed(1)}).`,
      );
    } else if (ph >= minPh - 0.5 && ph <= maxPh + 0.5) {
      phMatch = 'tolerable';
      score -= 6;
      reasons.push(
        `pH ${ph.toFixed(1)} близко к границе оптимума (${minPh.toFixed(1)}–${maxPh.toFixed(1)}) — культура допустима.`,
      );
    } else {
      phMatch = 'mismatch';
      if (status === 'ok') status = 'warn';
      score -= 22;
      reasons.push(
        `Отклонение по pH: у участка ${ph.toFixed(1)}, а культуре нужен диапазон ${minPh.toFixed(1)}–${maxPh.toFixed(1)}.`,
      );
    }

    // 4. Humus check
    if (soilSample.humusPct >= crop.minHumusPct) {
      reasons.push(
        `Запас гумуса (${soilSample.humusPct.toFixed(1)}%) достаточен (порог ${crop.minHumusPct.toFixed(1)}%).`,
      );
    } else {
      if (status === 'ok') status = 'warn';
      score -= 10;
      reasons.push(
        `Низкий гумус (${soilSample.humusPct.toFixed(1)}% при потребности от ${crop.minHumusPct.toFixed(1)}%) — внесите компост или сидераты.`,
      );
    }
  }

  const humusMatch: RotationCompatibilityResult['humusMatch'] =
    soilSample && soilSample.humusPct < crop.minHumusPct ? 'low' : 'good';

  let headline = 'Совместимо для посадки';
  if (status === 'forbidden') {
    headline = 'Посадка не рекомендуется (конфликт севооборота)';
  } else if (status === 'warn') {
    headline = 'Допустимо с корректировкой фона';
  }

  return {
    crop,
    status,
    score: Math.max(0, Math.min(100, Math.round(score))),
    headline,
    reasons,
    predecessorStatus,
    latestEntry,
    violatedReturn,
    phMatch,
    humusMatch,
  };
}

export interface NextSeasonRecommendations {
  foodCrops: RotationCompatibilityResult[];
  greenManures: RotationCompatibilityResult[];
}

export function recommendNextSeasonCrops(
  history: CropRotationEntry[],
  targetYear: number = new Date().getFullYear() + 1,
  latestSample?: SoilSample | null,
  targetZone?: string,
  limit = 6,
): NextSeasonRecommendations {
  const allEvaluated = CROP_ROTATION_LIST.map((crop) =>
    evaluateRotationCompatibility(crop.key, history, targetYear, targetZone, latestSample),
  )
    .filter((res): res is RotationCompatibilityResult => Boolean(res))
    .sort((a, b) => b.score - a.score);

  const foodCrops = allEvaluated
    .filter((r) => !r.crop.isGreenManure && r.status !== 'forbidden')
    .slice(0, limit);

  const greenManures = allEvaluated
    .filter((r) => r.crop.isGreenManure && r.status !== 'forbidden')
    .slice(0, Math.min(4, limit));

  return { foodCrops, greenManures };
}
