import { toLatinDigits } from '../utils/digits';

export interface MenuItem {
  name: string;
  price: number;
  categoryIndex: number;
  categoryName: string;
  emoji: string;
  available?: boolean;
}

export interface MenuCategory {
  name: string;
  emoji: string;
  items: MenuItem[];
}

export interface AdenZone {
  name: string;
  fee: number;
  lat: number;
  lng: number;
}

export interface BankAccount {
  id: string;
  title: string;
  accountNumber: string;
  description: string;
}

export interface PromoBanner {
  id: string;
  title: string;
  subtitle: string;
  price: number;
  oldPrice?: number;
  itemName: string;
  image: string;
  emoji: string;
}

export interface StorefrontSettings {
  restaurantName: string;
  restaurantSubtitle: string;
  heroTitle: string;
  heroSubtitle: string;
  announcementBanner: string;
  isStoreOpen: boolean;
  whatsappIntl: string;
  whatsappLocal: string;
  accountHolder: string;
  currencyLabel: string;
}

export interface StorefrontConfig {
  settings: StorefrontSettings;
  categories: MenuCategory[];
  promos: PromoBanner[];
  zones: AdenZone[];
  bankAccounts: BankAccount[];
}

export const RESTAURANT_NAME = 'جوكر العاصمة';
export const RESTAURANT_SUBTITLE = 'عدن - المنصورة - شارع خليفة';
export const WHATSAPP_INTL = '967781999079';
export const WHATSAPP_LOCAL = '781999079';
export const ACCOUNT_HOLDER = 'محمد نجيب الخادم محمد';

export const DEFAULT_STOREFRONT_SETTINGS: StorefrontSettings = {
  restaurantName: RESTAURANT_NAME,
  restaurantSubtitle: RESTAURANT_SUBTITLE,
  heroTitle: 'وجبتك الساخنة من المنصورة لباب بيتك',
  heroSubtitle: 'توصيل سريع داخل عدن • اختر من القائمة وأكّد طلبك مباشرة',
  announcementBanner: '',
  isStoreOpen: true,
  whatsappIntl: WHATSAPP_INTL,
  whatsappLocal: WHATSAPP_LOCAL,
  accountHolder: ACCOUNT_HOLDER,
  currencyLabel: 'ريال',
};

export const BRAND_LOGO_DATA_URI =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA4KCw0LCQ4NDA0QDw4RFiQXFhQUFiwgIRokNC43NjMuMjI6QVNGOj1OPjIySGJJTlZYXV5dOEVmbWVabFNbXVn/2wBDAQ8QEBYTFioXFypZOzI7WVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVlZWVn/wAARCABgAF8DASIAAhEBAxEB/8QAGwAAAgMBAQEAAAAAAAAAAAAAAAUDBAYHAQL/xAA1EAACAQMCBQEHAgQHAAAAAAABAgMABBEFEgYTITFBURQiYXGBkaEywRYjQtEkMzVSg5Lw/8QAGQEAAwEBAQAAAAAAAAAAAAAAAAMEAQIF/8QAJhEAAgIBAwQCAgMAAAAAAAAAAAECEQMEITESE0FRFMEicTJh8P/aAAwDAQACEQMRAD8A6TRRRQAUUUUAFFVNRvRZQh9u5mOFFJbvV5rmDlheXk+8VPcelT5dTDHs+TLNCs0TPtWRCw8BhmpKxgilVBKEcJ4cA4+9PIdYjjt4hcrLzcdTt7/GlYtWpfzVBY3oqG3uIrmPfC4YefUVNViaatGhRRRWgFFFFABWZ1HUZri4aONmWNTgBfNaWsnrE40be0LK1xOTyj35a+T8/FSapSkkk6XkZjxSyyUI8sGtLoqOYCo8CRwPwTUUtvNDjmRsoPY+D9aVWWmyagkl5dzOIgT1xukkPnaD3xTrR4H03iJtOFw01u0W/a3g9x08GpPiqXsry6GME0p21/X2Xrd2GrlCxEMEeCuemAPT518W/MvrK6kuJcR7wQW67PJx+BVZZf8AUZc9W90fVqklYx6TbW0f65zvI+vT/wB8K5U+b43f0hksSa6f0vtk2nIbe9geGTmQT5XOMHp6itDVK1sUgeM7txiTao9Ce5+tXa9DT43CNM82VW64CiiiqDAooooAr3jFYOnTJwaxfGSMuqxHHuGEBfua2l4M25+BFLL20g1W1FvcHZIv+XKP6TUOWS7ri/KVF+jyrFNTfBUjItdOt5UjZlt7Tmx7lXZvxnIPfPrSbhmZ5uIedKxaRkdmY+TinEc1joVrHFrE0D3EaFI9oLNyz4xSKPXrO2nY6HpLySnIEkhLEA+gFP7bbTGfJxwjkjy35GaJI9nKURiC4JIHQAA/3q/p8ftOqq2Mx26gD6DA/NV7S+uRoks2umWIzyiOKGOLDY8AD49e9QJxOV07dpemSOTKYwpyT0AOTj51NDSOMlvshM9UpRe27NSr5uzt7YwasVl+HtebVJ5bK8h5F8it1QEAj9iKm0m6t7HUJLF7meeeV9pd0OC4HXB+VV4043flktdSteDRUVDFcwzSyxRSBnhIDgf0k1NTTgKKKKAIrkboHGQOncnAFKHnso4y76haqoOCeYKu65DLc6NeQwIXlkjKqo8ms7o3B+nCBPbm592AGeNJPdXPbtSMmnhldyO4zcVSFmvahp8+re1RX0LqIljx7PzTkE9RuwKqpPPdjZbQapdjxhuWn/VB+9b+20bTbTHIsoEI87AT9zVma5t7baJpoos9g7Bc06jgwQsNbj0UteSvDyp43iMz7ivRh0Aye5HSpNF4Su7qx5l1eTWkcjFuSoIJ+J69PtV6Pi6RdR1DnxKbS1U7Vj6sx3hQcn50t1ziSbVtHk5cL2sazKuQ5y4IJIP4rQHvD2jWOm3RcZS9O9UV5g5ZM/qwPWl2raHqU+tPJbxDL++siOyAHHU58HxS/gs54m/4CPwtdHrKs6jJx4M3bx6tBriy+zrHbThFdAxk/SMZLdOtaSiitMbsKKKKDCpqtybTS7q4VQxijZgrdj0rnGn8Qz2+oLIDFDAiNiONNqsQp2g+T19TXS722S9s5raUsI5VKsVODg1nIOD9InmaZTM8I91U3YU4GM57mgKM0eLdUeWVmuCC0ZWNUUBVYkdcfLNLpU1HWbgzcm5upW7ttJH06YFdJkstF0eI3D21vFjsxXLE/DPXNVBxbYFMQw3DP2VAg6nwO9cucVyx0MGTIrhG0Ze34W1uWSUoi2ySjaxdwNy+hAzTO34ByQbq/OP9safuf7VKnEesCR5GsVMXU7SpG0A4PWrEfGkLKA1lLvPYKwOa47sR70Gbwr/TRc0bR9M0+/cwCUXirg81uu31A7EfGn1UbCKWRzeXaBJ5F2qnflr3x8/Jq9TESzSTpBRRRWnAUV5RmgD4niWeCSF87ZFKnBwcGszq2qaro0SwiGJ4gNqXG09vGR2BrU5r5kRJUKSKrowwVYZBrmUbWzodhyqD/KNr0czW7kvrwverLeSMCFUNjB+ArU20kkUSothbWuZkYb5Oxzt7Aeqmp7jhWwkk5kDS2z9/5bdB96h/hOGR91xfXMvXJGQKRGE4np5dTp8qVOl6p/ToTaxM93tCXpmlkPu28K9OuCfn19fSnHDvDgsyt1egNcd0TuE+PzpxYaXZacP8NCqse7nqx+tXc13HFv1SJcusfR2sey/3o9orzNGacQHtFeUZoA//2Q==';

const RAW_CATEGORIES: Array<[string, string, string]> = [
  [
    'البرجر',
    '🍔',
    `برجر دجاج جريل|1800
برجر زنجر|1700
برجر زنجر دبل|3500
برجر لحم دبل خارجي|6000
برجر زنجر مع الشبس|2200
برجر دجاج جريل دبل|3800
برجر لحم خارجي|3000
برجر دجاج جريل دبل مع الشبس|4000
برجر زنجر دبل مع الشبس|4000
برجر دجاج جريل مع الشبس|2300
برجر لحم بلدي|4000
برجر لحم دبل بلدي|8000`,
  ],
  [
    'البيتزا',
    '🍕',
    `بيتزا مارجريتا كبير|8000
بيتزا لحم لانشون كبير|8000
بيتزا جوكر العاصمة كبير|10500
بيتزا خضار كبير|8000
بيتزا مارجريتا وسط|7000
بيتزا نوتيلا كبير|9000
بيتزا نوتيلا وسط|8000
بيتزا بحري كبير|10500
بيتزا بحري وسط|9500
بيتزا جوكر العاصمة وسط|9500
بيتزا الفصول الأربعة كبير|10500
بيتزا الفصول الأربعة وسط|9500
بيتزا ماكس كبير|10500
بيتزا ماكس وسط|9500
بيتزا زنجر كبير|9000
بيتزا زنجر وسط|8000
بيتزا دجاج سوبريم كبير|9500
بيتزا دجاج سوبريم وسط|8500
بيتزا خضار وسط|7000
بيتزا محبين الأجبان كبير|9000
بيتزا محبين الأجبان وسط|8000
بيتزا نقانق كبير|9000
بيتزا نقانق وسط|8000
بيتزا لحم لانشون وسط|7000
بيتزا بالتونة كبير|9000
بيتزا بالتونة وسط|8000`,
  ],
  [
    'المشاوي',
    '🍢',
    `سندوتش كباب دجاج|1200
سندوتش كباب لحم|3000
سندوتش شيش طاووق|1500
سندوتش لحم أوصال|4000
صحن شيش طاووق 3 أسياخ|5500
صحن أوصال لحم 3 أسياخ|12000
صحن كباب لحم 3 أسياخ|9000
صحن كباب دجاج 3 أسياخ|4500
سندويتش ماكس مشاوي|3500
بروست على الفحم|7000
صحن جوانح دجاج|5500
صحن أوصال لحم 2 أسياخ|8000
صحن كباب لحم 2 أسياخ|6000
صحن مشاوي كبير|25000
صحن مشاوي وسط|19400
صحن مشاوي صغير|9700`,
  ],
  [
    'البروست',
    '🍗',
    `بروست رجل حراق|3500
بروست صدر|4000
بروست رجل|3500
بروست صدر حراق|4000`,
  ],
  [
    'الشاورما',
    '🌯',
    `شاورما عربي|1400
شاورما عربي مع الجبن|1800
شاورما عربي في طبق|1600
شاورما عربي مع الجبن في طبق|2000
شاورما رغيف|1000
شاورما دبل رغيف|1200
شاورما صاروخ|3000
شاورما صاروخ مع الجبن|3800
صحن شاورما عربي مقطع|5000
شاورما روتي بدون سلطة|1400
شاورما روتي مع الجبن بدون سلطة|1800
شاورما عربي دبل جبن|2200
شاورما عربي دبل جبن في طبق|2400
سندوتش شاورما رغيف مع الجبن|1400
شاورما روتي|1200
شاورما رغيف في طبق|1200
شاورما دبل رغيف في طبق|1400
صحن شاورما شامية|7000
شاورما عربي بدون سلطة|1600
شاورما عربي بدون سلطة في طبق|1800
شاورما عربي بدون سلطة مع الجبن|1800
شاورما عربي بدون سلطة مع الجبن في طبق|2200
شاورما عربي صاروخ بدون سلطة|3200
شاورما عربي صاروخ بدون سلطة مع الجبن|4000
شاورما رغيف بدون سلطة|1200
شاورما رغيف بدون سلطة دبل رغيف|1400
شاورما رغيف بدون سلطة مع الجبن|1600
شاورما رغيف بدون سلطة في طبق|1400
شاورما دبل رغيف بدون سلطة في طبق|1600
شاورما دبل رغيف بدون سلطة مع الجبن في طبق|2000
صحن شاورما عربي مقطع بدون سلطة|6000
صحن شاورما شامية بدون سلطة|9000`,
  ],
  [
    'المكرونة',
    '🍝',
    `مكرونة دجاج طويل|3500
مكرونة تونة قصير|3500
مكرونة خضار طويل|2500
مكرونة سبايسي طويل|2500
مكرونة ماكس طويل|5000
مكرونة نقانق طويل|3500
مكرونة دجاج قصير|3500
مكرونة تونة طويل|3500
مكرونة خضار قصير|2500
مكرونة سبايسي قصير|2500
مكرونة ماكس قصير|5000
مكرونة نقانق قصير|3500`,
  ],
  [
    'الأطباق',
    '🍽️',
    `صحن كساديا|5000
صحن بوب كورن|5000
صحن كاليفورنيا|4000
صحن بحري الجوكر|15000
بروست ديرك|7000`,
  ],
  [
    'الفطائر',
    '🥧',
    `فطيرة جوكر العاصمة كبير|10500
فطيرة جوكر العاصمة وسط|9500
فطيرة زنجر كبير|9000
فطيرة زنجر وسط|8000
فطيرة دجاج سوبريم كبير|9000
فطيرة دجاج سوبريم وسط|8000
فطيرة خضار كبير|8000
فطيرة خضار وسط|7000
فطيرة محبين الأجبان كبير|8000
فطيرة محبين الأجبان وسط|7000
فطيرة مارجريتا كبير|8000
فطيرة مارجريتا وسط|7000
فطيرة نقانق كبير|9000
فطيرة نقانق وسط|8000
فطيرة لحم لانشون كبير|10000
فطيرة لحم لانشون وسط|9000
فطيرة نوتيلا كبير|10000
فطيرة نوتيلا وسط|9000
فطيرة بالتونة كبير|9000
فطيرة بالتونة وسط|8000
فطيرة عش البلبل كبير|9000
فطيرة عش البلبل وسط|8000`,
  ],
  [
    'الزنجر',
    '🍗',
    `سندوتش زنجر|1200
سندوتش زنجر مع الجبن|1600
سندوتش زنجر مع الجبن والشبس|1900
زنجر عربي|1700
زنجر عربي مع الجبن|2100
زنجر عربي دبل الجبن|2500
زنجر صاروخ مع الجبن|4500
زنجر صاروخ|3500
زنجر رغيف|1200
صحن زنجر عربي مع الجبن مقطع|7000
صحن زنجر عربي مقطع|6000
صحن زنجر|5000
سندوتش زنجر مع الشبس|1500
سندوتش زنجر في طبق|1400
سندوتش زنجر مع الشبس في طبق|1700
سندوتش زنجر مع الجبن والشبس في طبق|2100
زنجر رغيف في طبق|1400
زنجر رغيف مع الجبن في طبق|1800
زنجر رغيف مع الجبن والشبس في طبق|2100`,
  ],
  [
    'الشبس',
    '🍟',
    `شبس مع الصوصات|1000
شبس مع الجبن|1400
شبس بارد|1000
شبس مع الجبن بارد|1400`,
  ],
  [
    'الفاهيتا',
    '🌮',
    `ملفوف عربي|1500
صحن فاهيتا|5000
سندوتش فاهيتا|1200
ملفوف عربي في طبق|1700
ملفوف عربي مع الجبن|1900
ملفوف عربي مع الجبن في طبق|2100
ملفوف عربي صاروخ|3000
ملفوف عربي صاروخ مع الجبن|3800
سندوتش فاهيتا مع الجبن|1600
سندوتش فاهيتا مع الجبن والشبس|1900
ملفوف عربي مع الشبس|1800
ملفوف عربي مع الجبن والشبس|2200
ملفوف عربي مع الجبن والشبس في طبق|2400`,
  ],
  [
    'اللخم',
    '🥙',
    `بروست لخم|4000
سندوتش لخم|2000
لخم عربي|2000
لخم عربي في طبق|2200
لخم عربي مع الجبن|2500
لخم عربي مع الجبن في طبق|2700
لخم عربي صاروخ|4000
لخم عربي صاروخ مع الجبن|5000
لخم عربي مع الشبس|2500
لخم عربي مع الجبن والشبس|3000
لخم عربي مع الجبن والشبس في طبق|3200`,
  ],
  [
    'البنجيز',
    '🥙',
    `صحن بنجيز|5500
سندوتش بنجيز|2000
بنجيز عربي|2500
بنجيز عربي في طبق|2700
بنجيز عربي مع الجبن|3000
بنجيز عربي مع الجبن في طبق|3200
بنجيز عربي صاروخ|5000
بنجيز عربي صاروخ مع الجبن|6000
بنجيز عربي مع الشبس|3000
بنجيز عربي مع الجبن والشبس|3500
بنجيز عربي مع الجبن والشبس في طبق|3700`,
  ],
  [
    'الشكن والجمبري والكرسبي',
    '🍤',
    `تشكن فرايز كبير|4000
تشكن فرايز صغير|3000
بروست جمبري|6000
بروست جمبري عرائسي|8000
كرسبي رول|3500`,
  ],
  [
    'العصائر والمشروبات',
    '🥤',
    `مانجو طبيعي|1000
مانجو مع التمر|1500
مانجو مع الفراولة|1500
عصير جوافة|1000
جوافة مع العنب|1500
جوافة مع الفراولة|1500
عصير شمام|1000
شمام مع الموز|1500
شمام مع الفراولة|1500
عصير عنب الفلفل صافي|1000
عنب الفلفل مع الفراولة|1500
عنب الفلفل مع الموز|1500
عنب الفلفل مع الجوافة|1500
عنب الفلفل مع الآيسكريم|1500
عصير كوكتيل فواكه|1500
عصير كنج العاصمة|2500
عصير فراولة صافي|1000
فراولة مع الحليب|1500
فراولة نص ضربة|1500
عصير كيوي|2000
كيوي مع الفراولة|2500
كيوي مع الموز والفراولة|3000
عصير حمضيات|2000
عصير موز مع الحليب|1000
موز مع التمر|1500
موز مع نوتيلا|1300
موز مع أوريو|1500
مكس موز|1500
عصير دلع بنات|1200
عصير عوار قلب|2000
عصير أوريو|2000
عصير جالكسي|2000
عصير طبقات|2000
عصير طبقتين|3000
عرائسي سبيشل|3000
عرائسي عائلي|3500
عصير مكسرات|2000
عصير أفوكادو صافي|2500
أفوكادو مع الفراولة|3000
أفوكادو مع المانجو|3000
أفوكادو مع المكسرات|3000
أفوكادو الجوكر العاصمة|3500
أفوكادو مع الكيوي|3000
أفوكادو مع كيوي والفراولة|3500
عصير ليلة خميس|3000
عصير السعادة|4000
عصير ملكي|3000
عصير برتقال كبس|3000
عصير تفاح كبس|3000
عصير أناناس كبس|3000
عصير عنب كبس|3000
عصير رمان كبس|3000
عصير فيتامين سي|3000
عصير جزر مع برتقال كبس|3000
عصير جزر صافي|1000
جزر مع البنجر|1200
عصير جزر مع الطماطم|1200
عصير زنجبيل أخضر|1000
عصير برتقال خلاط|1000
عصير تفاح خلاط|1000
عصير أناناس خلاط|1500
عصير عنب خلاط|1000
عصير رمان خلاط|1500
عصير عنب مع رمان|1500
عصير عنب رمان فراولة|1500
عصير عنب رمان مع الحليب|1500
عصير ليمون إسباني|1200
ليمون مع الحليب|500
ليمون مع النعناع|500
سلطة فواكه الكنج|3000
سلطة فواكه وسط|2500
سلطة فواكه صغير|2000
سلطة فواكه مع الكريمة الكنج|3000
سلطة فواكه مع الكريمة وسط|2500
سلطة فواكه مع الكريمة صغير|2000
ليمون|500
سلاش|1000
عصير مشكل جوكر العاصمة|2000
عرائسي صغير|2000
ميلك شيك نوتيلا|1500
ميلك شيك فراولة|1500
ميلك شيك أوريو|1500
ميلك شيك فانيليا|1500
ميلك الثريب|1000
عصير كريم|1000
ميلك شيك لوتس|1500
ميلك شيك ماكس|1500
عصير مشكل كبير|1500
موهيتو|1000
عصير حبحب|1000
عصير زبيب|1500
مانجو مع الحليب|1000
عرائسي صافي|1500
عصير الهناء|5000
عصير سبسترول|2000
عصير كريزي|3000
شراب كينزا|500
دبة ماء|300
شراب ليفت أب خاص بالمطعم|700
شراب سينالكو|500`,
  ],
  [
    'الإضافات',
    '➕',
    `جبن شرائح|400
جبن الموزاريلا كبير خاص بالبيتزا|2000
جبن الموزاريلا صغير خاص بالبيتزا|1500
إضافة دجاج كبير خاص بالبيتزا|2000
إضافة دجاج صغير خاص بالبيتزا|1500
علبة جبن|800
علبة صوص بروست|300
علبة صوص الجوكر|300
علبة مايونيز|300
علبة سلطة بروست|300
رغيف|100
علبة صوص أحمر عدني|800
شطة|100
كاتشب|100
طبق البروست فارغ|200
طبق سندوتش فارغ|200`,
  ],
];

export const MENU_CATEGORIES: MenuCategory[] = RAW_CATEGORIES.map(
  ([name, emoji, raw], categoryIndex) => ({
    name,
    emoji,
    items: raw.split('\n').map((line) => {
      const [itemName, priceStr] = line.split('|');
      return {
        name: itemName,
        price: Number(priceStr),
        categoryIndex,
        categoryName: name,
        emoji,
        available: true,
      };
    }),
  })
);

export const ALL_MENU_ITEMS: MenuItem[] = MENU_CATEGORIES.flatMap((c) => c.items);

export const PRICE_BY_ITEM: Record<string, number> = Object.fromEntries(
  ALL_MENU_ITEMS.map((item) => [item.name, item.price])
);

export const ADEN_ZONES: AdenZone[] = [
  { name: 'صلاح الدين', fee: 8000, lat: 12.7525, lng: 44.8768 },
  { name: 'الرباط', fee: 8000, lat: 12.9052, lng: 44.9785 },
  { name: 'البريقة', fee: 7000, lat: 12.7597, lng: 44.8998 },
  { name: 'التواهي', fee: 6500, lat: 12.7855, lng: 44.9852 },
  { name: 'المدينة الخضراء', fee: 6500, lat: 12.9125, lng: 44.9612 },
  { name: 'بئر احمد', fee: 6000, lat: 12.8384, lng: 44.9012 },
  { name: 'العريش', fee: 4500, lat: 12.8456, lng: 45.0562 },
  { name: 'كريتر', fee: 4500, lat: 12.7797, lng: 45.0367 },
  { name: 'المعلا', fee: 4500, lat: 12.7905, lng: 45.0089 },
  { name: 'القلوعة', fee: 4500, lat: 12.7875, lng: 44.9964 },
  { name: 'الشعب', fee: 4500, lat: 12.8234, lng: 44.9412 },
  { name: 'الشيخ إسحاق', fee: 4500, lat: 12.7918, lng: 45.0012 },
  { name: 'الكراع', fee: 4000, lat: 12.8984, lng: 44.9685 },
  { name: 'دار سعد', fee: 3500, lat: 12.8891, lng: 44.9825 },
  { name: 'إنماء الجديدة', fee: 3500, lat: 12.8435, lng: 44.9489 },
  { name: 'الحسوة', fee: 3500, lat: 12.8267, lng: 44.9565 },
  { name: 'خط عدن تعز', fee: 3500, lat: 12.8781, lng: 44.9742 },
  { name: 'إنماء', fee: 3000, lat: 12.8398, lng: 44.9622 },
  { name: 'السيلة', fee: 3000, lat: 12.8742, lng: 44.9924 },
  { name: 'الممدارة', fee: 3000, lat: 12.8615, lng: 45.0195 },
  { name: 'الكمسري', fee: 3000, lat: 12.8405, lng: 45.0255 },
  { name: 'مشروع مجور', fee: 3000, lat: 12.8668, lng: 45.0112 },
  { name: 'جعولة', fee: 3000, lat: 12.9012, lng: 44.9514 },
  { name: 'البساتين', fee: 3500, lat: 12.8862, lng: 44.9971 },
  { name: 'بئر فضل', fee: 3000, lat: 12.8512, lng: 44.9718 },
  { name: 'السفينة', fee: 2500, lat: 12.8572, lng: 45.0081 },
  { name: 'التقنية', fee: 2500, lat: 12.8495, lng: 44.9835 },
  { name: 'الإنشاءات', fee: 2500, lat: 12.8548, lng: 44.9854 },
  { name: 'شارع الخمسين', fee: 2500, lat: 12.8482, lng: 44.9912 },
  { name: 'الدرين', fee: 2500, lat: 12.8588, lng: 44.9964 },
  { name: 'الكود العثماني', fee: 2500, lat: 12.8685, lng: 45.0031 },
  { name: 'عمر المختار', fee: 2000, lat: 12.8562, lng: 45.0018 },
  { name: 'عبدالقوي', fee: 2000, lat: 12.8632, lng: 45.0015 },
  { name: 'الشيخ عثمان', fee: 2000, lat: 12.8645, lng: 45.0042 },
  { name: 'كابوتا', fee: 2000, lat: 12.8442, lng: 44.9876 },
  { name: 'كود بيجان', fee: 2000, lat: 12.8485, lng: 44.9942 },
  { name: 'شواطئ عدن', fee: 2000, lat: 12.8332, lng: 44.9985 },
  { name: 'شارع التسعين', fee: 2000, lat: 12.8491, lng: 44.9992 },
  { name: 'عبدالعزيز', fee: 1500, lat: 12.8428, lng: 45.0031 },
  { name: 'نجوي مكاوي', fee: 1500, lat: 12.8415, lng: 45.0052 },
  { name: 'ريمي', fee: 1500, lat: 12.8438, lng: 45.0074 },
  { name: 'الحجاز', fee: 1500, lat: 12.8465, lng: 45.0045 },
  { name: 'شارع الكثيري', fee: 1500, lat: 12.8458, lng: 44.9978 },
  { name: 'القاهرة', fee: 1500, lat: 12.8474, lng: 45.0065 },
  { name: 'شارع السجن', fee: 1500, lat: 12.8482, lng: 45.0035 },
  { name: 'مربع المنصورة', fee: 1000, lat: 12.8468, lng: 45.0021 },
  { name: 'منطقة أخرى (اكتبها في وصف العنوان)', fee: 0, lat: 12.8468, lng: 45.0021 },
];

export const BANK_ACCOUNTS: BankAccount[] = [
  {
    id: 'kuraimi_yer',
    title: 'الكريمي (يمني)',
    accountNumber: '120443892',
    description: 'حساب بالريال اليمني',
  },
  {
    id: 'kuraimi_sar',
    title: 'الكريمي (سعودي)',
    accountNumber: '3022092404',
    description: 'حساب بالريال السعودي',
  },
  {
    id: 'qutaibi',
    title: 'القطيبي (يمني / سعودي / دولار)',
    accountNumber: '63997196',
    description: 'يستقبل: ريال يمني، ريال سعودي، دولار',
  },
];

export const PROMOS: PromoBanner[] = [
  {
    id: 'promo-pizza',
    title: 'بيتزا جوكر العاصمة وسط',
    subtitle: 'الخلطة الخاصة بالمطعم',
    price: 9500,
    itemName: 'بيتزا جوكر العاصمة وسط',
    image: '/src/assets/images/promo_joker_pizza_1796323776655.jpg',
    emoji: '🍕',
  },
  {
    id: 'promo-zinger',
    title: 'برجر زنجر دبل',
    subtitle: 'مقرمش مع الجبن الذائب',
    price: 3500,
    itemName: 'برجر زنجر دبل',
    image: '/src/assets/images/promo_zinger_burger_1796323776654.jpg',
    emoji: '🍔',
  },
  {
    id: 'promo-shawarma',
    title: 'شاورما صاروخ',
    subtitle: 'تتبيلة الشام بالثومية',
    price: 3000,
    itemName: 'شاورما صاروخ',
    image: '/src/assets/images/promo_shawarma_rocket_1796323776857.jpg',
    emoji: '🌯',
  },
  {
    id: 'promo-seafood',
    title: 'صحن بحري الجوكر',
    subtitle: 'تشكيلة جمبري وفيليه طازجة',
    price: 15000,
    itemName: 'صحن بحري الجوكر',
    image: '/src/assets/images/promo_seafood_platter_1796323777600.jpg',
    emoji: '🍤',
  },
  {
    id: 'promo-juice',
    title: 'عصير كنج العاصمة',
    subtitle: 'طبقات فواكه ومكسرات طازجة',
    price: 2500,
    itemName: 'عصير كنج العاصمة',
    image: '/src/assets/images/promo_king_juice_1796323778052.jpg',
    emoji: '🥤',
  },
];

export const DEFAULT_STOREFRONT_CONFIG: StorefrontConfig = {
  settings: DEFAULT_STOREFRONT_SETTINGS,
  categories: MENU_CATEGORIES,
  promos: PROMOS,
  zones: ADEN_ZONES,
  bankAccounts: BANK_ACCOUNTS,
};

export function formatYER(amount: number, currencyLabel = 'ريال'): string {
  const safeCurrency = currencyLabel.trim() || 'ريال';
  return `${String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} ${safeCurrency}`;
}

export function normalizeArabic(input: string): string {
  return toLatinDigits(input)
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_WORDS = new Set(['مديريه', 'حي', 'منطقه', 'شارع']);

export function searchAdenZones(queryText: string, zones: AdenZone[] = ADEN_ZONES): number[] {
  if (zones.length === 0) return [];
  const tokens = normalizeArabic(queryText)
    .split(' ')
    .filter((token) => token.length > 0 && !STOP_WORDS.has(token));
  const lastIndex = zones.length - 1;
  const results: number[] = [];
  for (let i = 0; i < lastIndex; i++) {
    const normalizedZone = normalizeArabic(zones[i].name);
    if (tokens.every((t) => normalizedZone.includes(t))) {
      results.push(i);
    }
  }
  results.push(lastIndex);
  return results;
}
