/**
 * Mock content for the public pages during the UI phase. Legal texts and contact details move to
 * the backend (CMS/settings) once the API is wired.
 */
import type { LegalSection } from '@/components/public/legal/types'
import type { LocalizedText } from '@/composables/useLocalizedText'
import type { AppLocale } from '@/plugins/i18n'

/* ------------------------------------------------------------------ Landing */

/** Arabic writes the figure as the design does (+50.000); English and Urdu as 50,000+. */
export const landingStats: readonly { key: string; value: LocalizedText }[] = [
  { key: 'parts', value: { ar: '+50.000', en: '50,000+', ur: '50,000+' } },
  { key: 'categories', value: '14' },
  { key: 'brands', value: '22' },
  { key: 'carMakes', value: '24' },
]

export interface Testimonial {
  id: string
  quote: string
  name: string
  role: string
}

function repeatTestimonials(quote: string, name: string, role: string): Testimonial[] {
  return Array.from({ length: 15 }, (_, index) => ({ id: `t-${index + 1}`, quote, name, role }))
}

export const testimonials: Record<AppLocale, Testimonial[]> = {
  ar: repeatTestimonials(
    'البحث عن القطع ومتابعة الطلبات من مكان واحد بيساعدنا ننظم شغلنا بشكل أفضل.',
    'أحمد محمد',
    'تاجر قطع غيار سيارات',
  ),
  en: repeatTestimonials(
    'Finding parts and tracking orders in one place helps us run our business better.',
    'Ahmed Mohammed',
    'Car parts trader',
  ),
  ur: repeatTestimonials(
    'پرزوں کی تلاش اور آرڈرز کی نگرانی ایک ہی جگہ سے کرنے سے ہمیں اپنا کام بہتر طریقے سے منظم کرنے میں مدد ملتی ہے۔',
    'احمد محمد',
    'گاڑیوں کے اسپیئر پارٹس کے تاجر',
  ),
}

/* ------------------------------------------------------------------ Contact */

/* -------------------------------------------------------------------- Legal */

/** The supplier dashboard's terms until round four reads `GET supplier/terms`. */
export const termsAndConditions: Record<AppLocale, LegalSection[]> = {
  ar: [
    {
      id: 'introduction',
      title: 'مقدمة',
      blocks: [
        {
          type: 'paragraph',
          text: 'مرحبًا بك في منصة **Parts X**، المنصة المتخصصة في ربط موردي وتجار قطع غيار السيارات، وتسهيل عمليات البحث عن المنتجات وطلبها وتبادل عروض الأسعار وإتمام المعاملات التجارية.',
        },
        {
          type: 'paragraph',
          text: 'يُرجى قراءة هذه الشروط والأحكام بعناية قبل استخدام المنصة أو إنشاء حساب. إن تسجيلك أو استخدامك لأي من خدمات Parts X يعني موافقتك على الالتزام بجميع البنود الواردة في هذه الوثيقة.',
        },
      ],
    },
    {
      id: 'definitions',
      title: 'التعريفات',
      blocks: [
        {
          type: 'paragraph',
          text: 'لأغراض هذه الشروط، يكون للمصطلحات التالية المعاني الموضحة أمام كل منها:',
        },
        {
          type: 'list',
          items: [
            '**المنصة:** Parts X، وتشمل الموقع الإلكتروني والتطبيق والخدمات الرقمية المرتبطة بهما.',
            '**المستخدم:** أي شخص أو منشأة تقوم باستخدام المنصة.',
            '**التاجر:** المستخدم الذي يبحث عن قطع الغيار ويقوم بطلبها من الموردين.',
            '**المورد:** الشخص أو المنشأة التي تعرض قطع غيار السيارات وتقدم عروض الأسعار من خلال المنصة.',
            '**الحساب:** الحساب الإلكتروني الذي يتم إنشاؤه للوصول إلى خدمات المنصة.',
            '**الطلب:** طلب شراء يقدمه التاجر للحصول على منتج أو مجموعة من المنتجات.',
          ],
        },
      ],
    },
    {
      id: 'registration',
      title: 'شروط التسجيل وإنشاء الحساب',
      blocks: [
        {
          type: 'paragraph',
          text: 'للاستفادة من خدمات Parts X، يجب على المستخدم الالتزام بما يلي:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'تقديم بيانات صحيحة ودقيقة وكاملة عند التسجيل.',
            'أن يكون المستخدم مؤهلًا قانونيًا لممارسة النشاط التجاري أو استخدام المنصة.',
            'استخدام الحساب للأغراض التجارية المشروعة فقط.',
            'المحافظة على سرية بيانات تسجيل الدخول وعدم مشاركتها مع الآخرين.',
            'تحديث بيانات الحساب عند حدوث أي تغيير عليها.',
            'عدم إنشاء حسابات متعددة بهدف التحايل على سياسات المنصة.',
          ],
        },
        {
          type: 'paragraph',
          text: 'يحق لإدارة Parts X طلب مستندات إضافية للتحقق من هوية المستخدم أو نشاطه التجاري قبل تفعيل الحساب أو استمرار استخدامه.',
        },
      ],
    },
    {
      id: 'platform-use',
      title: 'استخدام المنصة',
      blocks: [
        {
          type: 'paragraph',
          text: 'تتيح Parts X للمستخدمين مجموعة من الخدمات، تشمل:',
        },
        {
          type: 'list',
          items: [
            'البحث عن قطع غيار السيارات باستخدام الاسم أو رقم القطعة أو الوصف.',
            'استعراض المنتجات المتاحة لدى الموردين.',
            'إرسال طلبات شراء للموردين.',
            'استقبال عروض الأسعار ومقارنتها.',
            'إضافة المنتجات وإدارة الكتالوج الخاص بالمورد.',
            'إدارة الطلبات ومتابعة حالتها.',
            'الاستفادة من خدمات المنصة الأخرى التي يتم توفيرها مستقبلًا.',
          ],
        },
        {
          type: 'paragraph',
          text: 'يلتزم جميع المستخدمين باستخدام هذه الخدمات بطريقة قانونية ومهنية، وعدم إساءة استخدامها أو استغلالها للإضرار بالمستخدمين الآخرين.',
        },
      ],
    },
    {
      id: 'trader-obligations',
      title: 'التزام التجار',
      blocks: [
        {
          type: 'paragraph',
          text: 'يلتزم التاجر عند استخدام المنصة بما يلي:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'التأكد من صحة بيانات الطلبات والكميات المطلوبة.',
            'مراجعة مواصفات المنتجات وأرقام القطع قبل تأكيد الطلب.',
            'الالتزام بالأسعار وشروط الشراء التي يوافق عليها.',
            'عدم تقديم طلبات وهمية أو غير جادة.',
            'التواصل مع الموردين بطريقة مهنية ومحترمة.',
            'الالتزام بشروط الدفع والاستلام المتفق عليها مع المورد.',
            'إبلاغ المورد والمنصة في حال وجود مشكلة تتعلق بالطلب.',
          ],
        },
      ],
    },
    {
      id: 'supplier-obligations',
      title: 'التزام الموردين',
      blocks: [
        {
          type: 'paragraph',
          text: 'يلتزم المورد المسجل على Parts X بما يلي:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'تقديم بيانات صحيحة عن المنتجات المعروضة.',
            'التأكد من دقة أرقام القطع والمواصفات الفنية والصور.',
            'تحديث الأسعار والكميات المتاحة بصورة مستمرة.',
            'تقديم عروض أسعار واضحة تتضمن السعر والكمية وأي شروط إضافية.',
            'الالتزام بالعروض والأسعار التي يتم تأكيدها مع التاجر.',
            'توضيح حالة المنتجات، سواء كانت جديدة أو مستعملة أو مجددة، متى كان ذلك منطبقًا.',
            'الالتزام بمواعيد التجهيز والشحن المتفق عليها.',
            'عدم عرض منتجات مقلدة أو مسروقة أو غير مصرح بتداولها.',
          ],
        },
      ],
    },
    {
      id: 'products-pricing',
      title: 'المنتجات والأسعار وعروض الأسعار',
      blocks: [
        {
          type: 'list',
          items: [
            'يتحمل المورد مسؤولية صحة المعلومات المتعلقة بالمنتجات التي يعرضها.',
            'قد تختلف الأسعار والكميات المتاحة من مورد إلى آخر.',
            'لا يُعد عرض المنتج على المنصة تأكيدًا نهائيًا لتوفره لدى المورد.',
            'تخضع الأسعار النهائية للتأكيد والاتفاق بين التاجر والمورد.',
            'يجب أن تكون عروض الأسعار واضحة ومحددة المدة متى تم تحديد مدة صلاحية لها.',
            'لا تتحمل Parts X مسؤولية أي اختلاف في بيانات المنتجات أو الأسعار ناتج عن معلومات غير صحيحة قدمها المورد.',
          ],
        },
      ],
    },
  ],
  en: [
    {
      id: 'introduction',
      title: 'Introduction',
      blocks: [
        {
          type: 'paragraph',
          text: 'Welcome to **Parts X**, the platform that connects car-parts suppliers and traders and makes it easier to find and order products, exchange quotations and complete business transactions.',
        },
        {
          type: 'paragraph',
          text: 'Please read these terms and conditions carefully before using the platform or creating an account. Registering for or using any Parts X service means you agree to every clause in this document.',
        },
      ],
    },
    {
      id: 'definitions',
      title: 'Definitions',
      blocks: [
        {
          type: 'paragraph',
          text: 'For the purposes of these terms, the following words have the meanings given next to them:',
        },
        {
          type: 'list',
          items: [
            '**Platform:** Parts X, including the website, the app and the related digital services.',
            '**User:** any person or business that uses the platform.',
            '**Trader:** a user who searches for spare parts and orders them from suppliers.',
            '**Supplier:** a person or business that offers car parts and sends quotations through the platform.',
            '**Account:** the online account created to access the platform services.',
            '**Order:** a purchase request a trader places for one or more products.',
          ],
        },
      ],
    },
    {
      id: 'registration',
      title: 'Registration and account',
      blocks: [
        {
          type: 'paragraph',
          text: 'To use Parts X services, a user must:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'Provide accurate, correct and complete information when registering.',
            'Be legally qualified to carry out business or use the platform.',
            'Use the account for lawful business purposes only.',
            'Keep login details confidential and not share them with others.',
            'Update the account details whenever they change.',
            'Not create multiple accounts to get around platform policies.',
          ],
        },
        {
          type: 'paragraph',
          text: "Parts X may request additional documents to verify a user's identity or business before activating an account or allowing its continued use.",
        },
      ],
    },
    {
      id: 'platform-use',
      title: 'Using the platform',
      blocks: [
        {
          type: 'paragraph',
          text: 'Parts X offers users a range of services, including:',
        },
        {
          type: 'list',
          items: [
            'Searching for car parts by name, part number or description.',
            'Browsing the products suppliers have available.',
            'Sending purchase orders to suppliers.',
            'Receiving and comparing quotations.',
            'Adding products and managing a supplier catalogue.',
            'Managing orders and tracking their status.',
            'Using other platform services made available in the future.',
          ],
        },
        {
          type: 'paragraph',
          text: 'All users must use these services lawfully and professionally, and must not misuse them or use them to harm other users.',
        },
      ],
    },
    {
      id: 'trader-obligations',
      title: 'Trader obligations',
      blocks: [
        {
          type: 'paragraph',
          text: 'When using the platform, a trader must:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'Check that order details and requested quantities are correct.',
            'Review product specifications and part numbers before confirming an order.',
            'Honour the prices and purchase terms they agree to.',
            'Not place fake or non-serious orders.',
            'Communicate with suppliers professionally and respectfully.',
            'Follow the payment and delivery terms agreed with the supplier.',
            'Tell the supplier and the platform about any problem with an order.',
          ],
        },
      ],
    },
    {
      id: 'supplier-obligations',
      title: 'Supplier obligations',
      blocks: [
        {
          type: 'paragraph',
          text: 'A supplier registered on Parts X must:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'Provide accurate information about the products offered.',
            'Make sure part numbers, technical specifications and photos are accurate.',
            'Keep prices and available quantities up to date.',
            'Send clear quotations that state the price, quantity and any extra conditions.',
            'Honour the offers and prices confirmed with the trader.',
            'State whether products are new, used or refurbished where relevant.',
            'Meet the agreed preparation and shipping times.',
            'Not offer counterfeit, stolen or unauthorised products.',
          ],
        },
      ],
    },
    {
      id: 'products-pricing',
      title: 'Products, prices and quotations',
      blocks: [
        {
          type: 'list',
          items: [
            'The supplier is responsible for the accuracy of the product information they publish.',
            'Prices and available quantities may differ from one supplier to another.',
            'Listing a product on the platform does not confirm that the supplier has it in stock.',
            'Final prices are subject to confirmation and agreement between the trader and the supplier.',
            'Quotations must be clear and, when a validity period is set, time-limited.',
            'Parts X is not responsible for differences in product details or prices caused by incorrect information provided by the supplier.',
          ],
        },
      ],
    },
  ],
  ur: [
    {
      id: 'introduction',
      title: 'تعارف',
      blocks: [
        {
          type: 'paragraph',
          text: '**Parts X** پلیٹ فارم میں خوش آمدید، یہ گاڑیوں کے اسپیئر پارٹس کے سپلائرز اور تاجروں کو آپس میں جوڑنے، اور مصنوعات کی تلاش، آرڈر دینے، کوٹیشنز کے تبادلے اور تجارتی لین دین کی تکمیل کو آسان بنانے والا خصوصی پلیٹ فارم ہے۔',
        },
        {
          type: 'paragraph',
          text: 'پلیٹ فارم استعمال کرنے یا اکاؤنٹ بنانے سے پہلے براہِ کرم ان شرائط و ضوابط کو غور سے پڑھیں۔ Parts X کی کسی بھی سروس کے لیے آپ کی رجسٹریشن یا اس کا استعمال اس بات کا اظہار ہے کہ آپ اس دستاویز میں درج تمام شقوں کی پابندی پر رضامند ہیں۔',
        },
      ],
    },
    {
      id: 'definitions',
      title: 'تعریفات',
      blocks: [
        {
          type: 'paragraph',
          text: 'ان شرائط کے مقاصد کے لیے، درج ذیل اصطلاحات کے وہی معنی ہوں گے جو ہر ایک کے سامنے بیان کیے گئے ہیں:',
        },
        {
          type: 'list',
          items: [
            '**پلیٹ فارم:** Parts X، جس میں ویب سائٹ، ایپ اور ان سے منسلک ڈیجیٹل خدمات شامل ہیں۔',
            '**صارف:** کوئی بھی شخص یا ادارہ جو پلیٹ فارم استعمال کرتا ہے۔',
            '**تاجر:** وہ صارف جو اسپیئر پارٹس تلاش کرتا ہے اور سپلائرز سے انہیں آرڈر کرتا ہے۔',
            '**سپلائر:** وہ شخص یا ادارہ جو پلیٹ فارم کے ذریعے گاڑیوں کے اسپیئر پارٹس پیش کرتا ہے اور کوٹیشنز فراہم کرتا ہے۔',
            '**اکاؤنٹ:** پلیٹ فارم کی خدمات تک رسائی کے لیے بنایا گیا الیکٹرانک اکاؤنٹ۔',
            '**آرڈر:** خریداری کی وہ درخواست جو تاجر کسی پروڈکٹ یا مصنوعات کے مجموعے کے حصول کے لیے جمع کراتا ہے۔',
          ],
        },
      ],
    },
    {
      id: 'registration',
      title: 'رجسٹریشن اور اکاؤنٹ بنانے کی شرائط',
      blocks: [
        {
          type: 'paragraph',
          text: 'Parts X کی خدمات سے فائدہ اٹھانے کے لیے صارف پر درج ذیل کی پابندی لازم ہے:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'رجسٹریشن کے وقت درست، صحیح اور مکمل معلومات فراہم کرنا۔',
            'صارف کا تجارتی سرگرمی انجام دینے یا پلیٹ فارم استعمال کرنے کے لیے قانونی طور پر اہل ہونا۔',
            'اکاؤنٹ کو صرف جائز تجارتی مقاصد کے لیے استعمال کرنا۔',
            'لاگ ان کی معلومات کو خفیہ رکھنا اور دوسروں کے ساتھ شیئر نہ کرنا۔',
            'اکاؤنٹ کی معلومات میں کسی بھی تبدیلی کی صورت میں انہیں اپ ڈیٹ کرنا۔',
            'پلیٹ فارم کی پالیسیوں سے بچنے کے لیے متعدد اکاؤنٹس نہ بنانا۔',
          ],
        },
        {
          type: 'paragraph',
          text: 'Parts X کی انتظامیہ کو حق حاصل ہے کہ وہ اکاؤنٹ فعال کرنے یا اس کا استعمال جاری رکھنے سے پہلے صارف کی شناخت یا تجارتی سرگرمی کی تصدیق کے لیے اضافی دستاویزات طلب کرے۔',
        },
      ],
    },
    {
      id: 'platform-use',
      title: 'پلیٹ فارم کا استعمال',
      blocks: [
        {
          type: 'paragraph',
          text: 'Parts X صارفین کو متعدد خدمات فراہم کرتا ہے، جن میں شامل ہیں:',
        },
        {
          type: 'list',
          items: [
            'نام، پارٹ نمبر یا تفصیل کے ذریعے گاڑیوں کے اسپیئر پارٹس کی تلاش۔',
            'سپلائرز کے پاس دستیاب مصنوعات دیکھنا۔',
            'سپلائرز کو خریداری کے آرڈرز بھیجنا۔',
            'کوٹیشنز وصول کرنا اور ان کا موازنہ کرنا۔',
            'مصنوعات شامل کرنا اور سپلائر کے کیٹلاگ کا انتظام کرنا۔',
            'آرڈرز کا انتظام کرنا اور ان کی صورتِ حال پر نظر رکھنا۔',
            'مستقبل میں فراہم کی جانے والی پلیٹ فارم کی دیگر خدمات سے استفادہ کرنا۔',
          ],
        },
        {
          type: 'paragraph',
          text: 'تمام صارفین ان خدمات کو قانونی اور پیشہ ورانہ انداز میں استعمال کرنے کے پابند ہیں، اور دوسرے صارفین کو نقصان پہنچانے کے لیے ان کا غلط استعمال یا استحصال نہیں کریں گے۔',
        },
      ],
    },
    {
      id: 'trader-obligations',
      title: 'تاجروں کی ذمہ داریاں',
      blocks: [
        {
          type: 'paragraph',
          text: 'پلیٹ فارم استعمال کرتے وقت تاجر درج ذیل کا پابند ہے:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'آرڈرز کی معلومات اور مطلوبہ مقدار کی درستگی یقینی بنانا۔',
            'آرڈر کی تصدیق سے پہلے مصنوعات کی تفصیلات اور پارٹ نمبرز کا جائزہ لینا۔',
            'منظور کردہ قیمتوں اور خریداری کی شرائط کی پابندی کرنا۔',
            'جعلی یا غیر سنجیدہ آرڈرز نہ دینا۔',
            'سپلائرز کے ساتھ پیشہ ورانہ اور باوقار انداز میں رابطہ رکھنا۔',
            'سپلائر کے ساتھ طے شدہ ادائیگی اور وصولی کی شرائط کی پابندی کرنا۔',
            'آرڈر سے متعلق کسی مسئلے کی صورت میں سپلائر اور پلیٹ فارم کو مطلع کرنا۔',
          ],
        },
      ],
    },
    {
      id: 'supplier-obligations',
      title: 'سپلائرز کی ذمہ داریاں',
      blocks: [
        {
          type: 'paragraph',
          text: 'Parts X پر رجسٹرڈ سپلائر درج ذیل کا پابند ہے:',
        },
        {
          type: 'list',
          ordered: true,
          items: [
            'پیش کردہ مصنوعات کے بارے میں درست معلومات فراہم کرنا۔',
            'پارٹ نمبرز، تکنیکی تفصیلات اور تصاویر کی درستگی یقینی بنانا۔',
            'قیمتوں اور دستیاب مقدار کو مسلسل اپ ڈیٹ کرنا۔',
            'واضح کوٹیشنز فراہم کرنا جن میں قیمت، مقدار اور کوئی بھی اضافی شرائط شامل ہوں۔',
            'تاجر کے ساتھ تصدیق شدہ پیشکشوں اور قیمتوں کی پابندی کرنا۔',
            'جہاں لاگو ہو، مصنوعات کی حالت واضح کرنا، خواہ وہ نئی ہوں، استعمال شدہ ہوں یا ری کنڈیشنڈ۔',
            'طے شدہ تیاری اور شپنگ کے اوقات کی پابندی کرنا۔',
            'جعلی، چوری شدہ یا غیر مجاز مصنوعات پیش نہ کرنا۔',
          ],
        },
      ],
    },
    {
      id: 'products-pricing',
      title: 'مصنوعات، قیمتیں اور کوٹیشنز',
      blocks: [
        {
          type: 'list',
          items: [
            'سپلائر اپنی پیش کردہ مصنوعات سے متعلق معلومات کی درستگی کا ذمہ دار ہے۔',
            'قیمتیں اور دستیاب مقدار ایک سپلائر سے دوسرے سپلائر میں مختلف ہو سکتی ہیں۔',
            'پلیٹ فارم پر کسی پروڈکٹ کا دکھایا جانا سپلائر کے پاس اس کی دستیابی کی حتمی تصدیق نہیں ہے۔',
            'حتمی قیمتیں تاجر اور سپلائر کے درمیان تصدیق اور اتفاق سے مشروط ہیں۔',
            'کوٹیشنز واضح ہونی چاہئیں، اور اگر ان کی میعاد مقرر کی گئی ہو تو ان کی مدت متعین ہونی چاہیے۔',
            'سپلائر کی فراہم کردہ غلط معلومات کے نتیجے میں مصنوعات کی تفصیلات یا قیمتوں میں کسی فرق کی ذمہ داری Parts X پر نہیں ہوگی۔',
          ],
        },
      ],
    },
  ],
}
