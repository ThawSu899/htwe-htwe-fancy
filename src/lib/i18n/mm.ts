// Burmese (Unicode) Localization Dictionary for Htwe Htwe Jewelry Rental Manager
// All UI strings are kept centralized in this file.

export const mm = {
  appName: 'ထွေးထွေး ရတနာ အငှားဆိုင်',
  appSubtitle: 'ရတနာပစ္စည်း အငှားစီမံခန့်ခွဲမှု စနစ် (ဟင်္သာတမြို့)',
  storeLocation: 'ဟင်္သာတမြို့',

  // Navigation
  nav: {
    today: 'ဒီကနေ့',
    items: 'ပစ္စည်းများ',
    calendar: 'ပြက္ခဒိန်',
    newRental: 'အသစ်ငှားရန်',
    customers: 'ဖောက်သည်များ',
    money: 'ငွေစာရင်း',
  },

  // Role labels
  roles: {
    owner: 'ဆိုင်ရှင် (Owner)',
    staff: 'အရောင်းဝန်ထမ်း (Staff)',
    switchRole: 'အသုံးပြုသူ အဆင့်ပြောင်းမည်',
  },

  // Auth & Login
  auth: {
    loginTitle: 'အကောင့်ဝင်ရောက်ရန်',
    loginSubtitle: 'ထွေးထွေး ရတနာ အငှားစီမံခန့်ခွဲမှု စနစ်',
    email: 'အီးမေးလ် (Email)',
    password: 'စကားဝှက် (Password)',
    loginButton: 'အကောင့်ဝင်မည်',
    loggingIn: 'ဝင်ရောက်နေပါသည်...',
    logout: 'အကောင့်ထွက်မည်',
    loginError: 'အီးမေးလ် သို့မဟုတ် စကားဝှက် မှားယွင်းနေပါသည်။',
    firstOwnerNotice: 'ပထမဆုံး ဆိုင်ရှင်အကောင့် ပြုလုပ်နည်း:',
    firstOwnerSteps: 'Supabase Authentication တွင် အကောင့်ဖွင့်ပြီး SQL Editor တွင် UPDATE profiles SET role = \'owner\' WHERE id = (SELECT id FROM auth.users WHERE email = \'...\' LIMIT 1); ဟု run ပေးပါ။',
    sessionRequired: 'ဤစာမျက်နှာကို ကြည့်ရှုရန် အကောင့်ဝင်ထားရန် လိုအပ်ပါသည်။',
    demoNotice: 'စမ်းသပ်မုဒ် - ဒေတာများ သိမ်းမထားပါ',
  },

  // Numeral Switcher
  numerals: {
    burmese: 'မြန်မာဂဏန်း (၁၂၃)',
    western: 'အင်္ဂလိပ်ဂဏန်း (123)',
    toggle: 'ဂဏန်းပြောင်းရန်',
  },

  // Common UI actions
  actions: {
    save: 'သိမ်းဆည်းမည်',
    cancel: 'မလုပ်တော့ပါ',
    delete: 'ဖျက်မည်',
    edit: 'ပြင်ဆင်မည်',
    duplicate: 'ပုံတူပွားမည်',
    search: 'ရှာဖွေရန်...',
    filter: 'စစ်ထုတ်မည်',
    importCsv: 'CSV မှ စာရင်းသွင်းမည်',
    confirm: 'အတည်ပြုမည်',
    viewDetails: 'အသေးစိတ်ကြည့်ရန်',
    callPhone: 'ဖုန်းခေါ်မည်',
    returnItem: 'ပစ္စည်းပြန်အပ်မည်',
    markPickedUp: 'ပစ္စည်းထုတ်ပေးလိုက်ပြီ',
    cancelRental: 'ငှားရမ်းမှု ပယ်ဖျက်မည်',
    printReceipt: 'ဘောင်ချာထုတ်မည်',
    back: 'နောက်သို့',
    next: 'ရှေ့သို့',
    addNewCustomer: 'ဖောက်သည်အသစ် ထည့်မည်',
    addNewItem: 'ပစ္စည်းအသစ် ထည့်မည်',
    addRepair: 'ပြင်ဆင်စရိတ် ထည့်မည်',
  },

  // Statuses
  itemStatus: {
    available: 'ငှားရန်ရနိုင်သော',
    in_shop: 'ဆိုင်တွင်းရှိ',
    rented: 'ငှားထားဆဲ',
    cleaning: 'သန့်စင်ဆဲ',
    repair: 'ပြင်ဆင်ဆဲ',
    damaged: 'ပျက်စီးစာရင်း',
  },

  rentalStatus: {
    booked: 'ကြိုတင်စာရင်းသွင်းထား',
    picked_up: 'ပစ္စည်းထုတ်ယူသွားပြီ',
    returned: 'ပြန်လည်အပ်နှံပြီး',
    cancelled: 'ပယ်ဖျက်ပြီး',
    pending_conflict: 'ပဋိပက္ခစောင့်ဆိုင်းဆဲ',
  },

  condition: {
    good: 'ကောင်းမွန် (စုံလင်)',
    minor_damage: 'အနည်းငယ် ထိခိုက်မှုရှိ',
    damaged: 'ပျက်စီးချွတ်ယွင်း',
    missing: 'ပစ္စည်း ပျောက်ဆုံး',
  },

  // Today Screen
  today: {
    title: 'ဒီကနေ့ လုပ်ငန်းတာဝန်များ',
    pickupsToday: 'ယနေ့ ပစ္စည်းထုတ်ရန်',
    returnsToday: 'ယနေ့ ပြန်အပ်ရန်',
    overdueRentals: 'ရက်ကျော်နေသော စာရင်းများ',
    noPickups: 'ယနေ့ ပစ္စည်းထုတ်ရန် စာရင်းမရှိပါ။',
    noReturns: 'ယနေ့ ပြန်အပ်ရန် စာရင်းမရှိပါ။',
    noOverdue: 'ရက်ကျော်နေသော ငှားရမ်းမှု မရှိပါ။ အားလုံး ပုံမှန်ဖြစ်ပါသည်။',
    daysOverdue: 'ရက်ကျော်လွန်မှု',
    lateFeeAccrued: 'ကျသင့်ဒဏ်ကြေး (ယခုအထိ)',
  },

  // Items Screen
  items: {
    title: 'ရတနာပစ္စည်းများ စာရင်း',
    itemCode: 'ပစ္စည်းကုဒ်',
    itemName: 'ပစ္စည်းအမည်',
    setGroup: 'အတွဲအစုံ အုပ်စု',
    piecesCount: 'ပစ္စည်းအရေအတွက် (ခု/အတွဲ)',
    dailyRentPrice: 'တစ်ရက်ငှားရမ်းခ',
    lateFeePerDay: 'တစ်ရက်ဒဏ်ကြေး',
    purchasePrice: 'မူရင်းဝယ်ယူတန်ဖိုး (ဆိုင်ရှင်သာ)',
    status: 'လက်ရှိအခြေအနေ',
    photo: 'ပစ္စည်းဓာတ်ပုံ',
    notes: 'မှတ်ချက်',
    csvInstructions: 'CSV ဖိုင်တွင် code, name, pieces_count, daily_rent_price, late_fee_per_day, purchase_price ကော်လံများ ပါဝင်ရပါမည်။',
    duplicateSuccess: 'ပစ္စည်းကို မိတ္တူပွားပြီးပါပြီ။',
  },

  // Booking Calendar
  calendar: {
    title: 'ကြိုတင်ရက်ချိန်း ပြက္ခဒိန်',
    bufferNote: 'မီးခိုးရောင်အစင်းသည် ပစ္စည်းစစ်ဆေး/သန့်စင်ရန် သတ်မှတ်ထားသော ကြားခံရက် (Buffer Day) ဖြစ်ပါသည်။',
    available: 'ငှားရမ်းနိုင်',
    booked: 'ကြိုတင်ငှားပြီး',
    buffer: 'ကြားခံရက် (သန့်စင်/စစ်ဆေး)',
  },

  // New Rental Flow
  newRental: {
    title: 'အသစ်ငှားရမ်းခြင်း စာရင်းသွင်းရန်',
    step1: '၁။ ဖောက်သည်ရှာဖွေခြင်း',
    step2: '၂။ ရက်စွဲနှင့် ပစ္စည်းရွေးချယ်ခြင်း',
    step3: '၃။ ငွေကြေးတွက်ချက်မှုနှင့် စရန်ငွေ',
    step4: '၄။ ထုတ်ပေးချိန် စစ်ဆေးမှုနှင့် ဓာတ်ပုံ',
    step5: '၅။ အတည်ပြုခြင်း',
    phoneLookup: 'ဖောက်သည် ဖုန်းနံပါတ်ဖြင့် ရှာပါ',
    customerFound: 'ဖောက်သည်တွေ့ရှိပါသည်',
    customerNotFound: 'ဤဖုန်းနံပါတ်ဖြင့် မှတ်တမ်းမရှိပါ။ အသစ်ထည့်သွင်းပေးပါ။',
    flaggedWarning: 'သတိပေးချက်: ဤဖောက်သည်သည် ယခင်က ပြဿနာရှိခဲ့ဖူးသည့် မှတ်တမ်းဝင် ဖောက်သည်ဖြစ်ပါသည်!',
    pickupDate: 'စတင်ထုတ်ယူမည့်ရက်',
    returnDate: 'ပြန်လည်အပ်နှံမည့်ရက်',
    rentalDays: 'ငှားရမ်းသည့်ရက် အရေအတွက်',
    selectItems: 'ငှားရမ်းမည့် ပစ္စည်းများ ရွေးပါ',
    onlyAvailableShown: 'ရွေးချယ်ထားသော ရက်စွဲများအတွက် အားလပ်နေသော ပစ္စည်းများကိုသာ ပြသထားပါသည်။',
    totalRentalFee: 'စုစုပေါင်း ငှားရမ်းခ',
    advancePaid: 'စရန်ငွေ (လက်ခံရရှိငွေ)',
    depositAmount: 'အာမခံ စပေါ်ငွေ (ထိန်းသိမ်းငွေ)',
    remainingBalance: 'ပစ္စည်းပြန်အပ်ချိန် ပေးချေရန်ကျန်ငွေ',
    photoOutPrompt: 'ပစ္စည်းထုတ်ပေးချိန် အခြေအနေ ဓာတ်ပုံရိုက်ပါ/တင်ပါ',
    reviewSummary: 'ငှားရမ်းမှု အတည်ပြုချက် အကျဉ်းချုပ်',
  },

  // Return Flow
  returnFlow: {
    title: 'ပစ္စည်းပြန်လည်အပ်နှံခြင်း စစ်ဆေးမှု',
    inspectItems: 'ပစ္စည်း အစစ်အဆေးနှင့် ပြန်လည်ရေတွက်မှု',
    piecesOut: 'ထုတ်ပေးခဲ့သည့် အရေအတွက်',
    piecesIn: 'ပြန်လည်လက်ခံရရှိသည့် အရေအတွက်',
    conditionIn: 'ပြန်လည်လက်ခံချိန် အခြေအနေ',
    photoCompare: 'ထုတ်ပေးစဉ် နှင့် ပြန်အပ်စဉ် ဓာတ်ပုံ ယှဉ်ကြည့်ခြင်း',
    mismatchWarning: 'သတိပေးချက်: ပစ္စည်းအရေအတွက် လျော့နည်းနေပါသည် သို့မဟုတ် ပျက်စီး/ပျောက်ဆုံးမှု ရှိနေပါသည်!',
    daysLate: 'ရက်ကျော်လွန်မှု (ရက်)',
    lateFeeDue: 'ရက်ကျော်ဒဏ်ကြေး',
    damageFeeDue: 'ပစ္စည်းပျက်စီး/ပျောက်ဆုံး လျော်ကြေး',
    damageFeeSuggest: 'အကြံပြုလျော်ကြေး (ပစ္စည်းဝယ်ယူတန်ဖိုး):',
    depositHeldTotal: 'လက်ဝယ်ရှိ စပေါ်ငွေ စုစုပေါင်း',
    depositDeductions: 'စပေါ်ငွေမှ ဖြတ်တောက်မှု (ဒဏ်ကြေး + လျော်ကြေး + ငှားရမ်းခကျန်ငွေ)',
    netDepositRefund: 'ဖောက်သည်ထံ ပြန်အမ်းရမည့် စပေါ်ငွေ အသားတင်',
    extraPaymentRequired: 'ဖောက်သည်မှ ထပ်မံပေးချေရန် လိုအပ်ငွေ',
    completeReturnAction: 'ပြန်အပ်ခြင်း အပြီးသတ်မှတ်မည်',
  },

  // Customers
  customers: {
    title: 'ဖောက်သည်များ စာရင်း',
    customerName: 'အမည်',
    phone: 'ဖုန်းနံပါတ် (၁)',
    phone2: 'ဖုန်းနံပါတ် (၂)',
    address: 'နေရပ်လိပ်စာ',
    nrcPhoto: 'မှတ်ပုံတင် ဓာတ်ပုံ',
    notes: 'မှတ်ချက်/အချက်အလက်',
    flaggedCustomer: 'သတိပြုရမည့် ဖောက်သည်',
    rentalHistory: 'ယခင် ငှားရမ်းခဲ့ဖူးသည့် မှတ်တမ်းများ',
    noHistory: 'ငှားရမ်းမှု မှတ်တမ်း မရှိသေးပါ။',
  },

  // Money & Financial Report (Owner Only)
  money: {
    title: 'ငွေစာရင်းနှင့် အမြတ်အစွန်း အစီရင်ခံစာ',
    ownerOnlyNote: 'ဤစာမျက်နှာကို ဆိုင်ရှင် (Owner) တစ်ဦးတည်းသာ ကြည့်ရှုခွင့်ရှိပါသည်။',
    dateFilter: 'ရက်စွဲအပိုင်းအခြား ရွေးပါ',
    allTime: 'စတင်ချိန်မှ ယနေ့အထိ',
    thisMonth: 'ယခုလ စာရင်း',
    today: 'ယနေ့ စာရင်း',
    totalIncome: 'အမှန်တကယ်ရရှိသော စုစုပေါင်းဝင်ငွေ',
    incomeDescription: 'စရန်ငွေ + ငှားရမ်းခကျန်ငွေ + ရက်လွန်ဒဏ်ကြေး + လျော်ကြေး ရရှိငွေများ',
    depositsHeld: 'လက်ဝယ်ထိန်းသိမ်းထားသော စပေါ်ငွေ (Deposits Held)',
    depositsHeldDescription: 'သတိပြုရန်: ဤငွေသည် ဖောက်သည်ထံ ပြန်အမ်းရမည့်ငွေဖြစ်ပြီး ဆိုင်၏ဝင်ငွေအဖြစ် မည်သည့်အခါမျှ မထည့်သွင်းပါ',
    unpaidBalances: 'ရရန်ကျန်ငွေများ (Unpaid Balances)',
    totalRepairs: 'ပစ္စည်းပြင်ဆင်စရိတ် စုစုပေါင်း',
    netProfit: 'အသားတင်အမြတ် (ဝင်ငွေ - ပြင်ဆင်စရိတ်)',
    itemRoiTitle: 'ပစ္စည်းတစ်ခုချင်းစီ၏ ဝင်ငွေနှင့် ပြင်ဆင်စရိတ် နှိုင်းယှဉ်ချက်',
    itemCode: 'ပစ္စည်းကုဒ်',
    itemRentIncome: 'ငှားရမ်းခဝင်ငွေ',
    itemRepairCost: 'ပြင်ဆင်စရိတ်',
    itemNet: 'အသားတင်ရရှိငွေ',
  },

  // Units and Currency
  units: {
    kyat: 'ကျပ်',
    pieces: 'ခု',
    days: 'ရက်',
    times: 'ကြိမ်',
  },
}
