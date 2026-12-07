/**
 * Local mock data for the account and wallet screens (UI phase only).
 * Replaced by API calls once the backend endpoints are wired.
 */
import type { LocalizedText } from '@/composables/useLocalizedText'
import { bankNames, companyNamePlaceholder, type BankId } from '@/mocks/names'

export interface AccountProfile {
  name: string
  phone: string
  email: string
  isVerified: boolean
}

export type CompanyDocumentKind = 'commercialRegister' | 'taxRegister' | 'nationalAddress'

export interface CompanyDocument {
  kind: CompanyDocumentKind
  url: string
}

export interface CompanyInfo {
  name: string
  unifiedNumber: string
  commercialRegister: string
  taxNumber: string
  nationalAddress: string
  documents: CompanyDocument[]
}

/**
 * What the address form fills in: a city and one address text. The form keeps city, district,
 * street and building as fields and composes the text from them.
 */
export interface TraderAddressValues {
  cityId: string
  address: string
}

/**
 * One of the trader's shipping addresses (Figma "عناوين الشحن"). Exactly one is the default while
 * there are any: the cart delivers to it.
 */
export interface TraderAddress extends TraderAddressValues {
  id: string
  isDefault: boolean
}

/**
 * How many shipping addresses and bank accounts a trader may keep: the API returns them as `max`
 * with every list (settings, 10 and 5); past them it answers `422`.
 */
export const ADDRESS_LIMIT = 10
export const BANK_ACCOUNT_LIMIT = 5

/**
 * A new account waits for the admin («قيد المراجعة») before it can be used; the admin approves it
 * or rejects it with a reason (spec 022).
 */
export type BankAccountStatus = 'pending' | 'approved' | 'rejected'

export interface BankAccount {
  id: string
  bankId: string
  beneficiary: LocalizedText
  /** IBAN without spaces, e.g. SA0380000000608010167519. */
  iban: string
  status: BankAccountStatus
  /** Only an approved account can be the default, which withdrawals preselect. */
  isDefault: boolean
  /**
   * An edit of an approved account waiting for the admin. Until it is approved the account keeps
   * the details above, stays usable for withdrawals and keeps its default (C-257).
   */
  pendingChange?: Pick<BankAccount, 'bankId' | 'beneficiary' | 'iban'>
  /** Why the admin rejected a `rejected` account. Editing it sends it for review again. */
  rejectionReason?: LocalizedText
  /**
   * Why the admin rejected the last edit of an approved account: the account kept its details and
   * stays in force (the API's `change_rejection_reason`).
   */
  changeRejectionReason?: LocalizedText
}

/** Saudi banks offered in the bank account and withdrawal forms. */
export const saudiBanks: Array<{ id: BankId; name: LocalizedText }> = [
  { id: 'alrajhi', name: bankNames.alrajhi },
  { id: 'snb', name: bankNames.snb },
  { id: 'riyad', name: bankNames.riyad },
  { id: 'sab', name: bankNames.sab },
  { id: 'alinma', name: bankNames.alinma },
  { id: 'albilad', name: bankNames.albilad },
  { id: 'aljazira', name: bankNames.aljazira },
  { id: 'anb', name: bankNames.anb },
]

export type WalletOperation =
  'walletWithdrawal' | 'returnRefund' | 'cardFee' | 'deposit' | 'purchase' | 'withdrawal'
export type WalletStatus = 'accepted' | 'rejected' | 'pending'

export interface WalletTransaction {
  id: string
  reference: string
  operation: WalletOperation
  /** Signed: positive credits the wallet, negative debits it. */
  amount: number
  /** ISO date (yyyy-mm-dd). */
  date: string
  note: LocalizedText | null
  status: WalletStatus
}

export const accountProfile: AccountProfile = {
  name: 'فهد العتيبي',
  phone: '05512345678',
  email: 'username@gmail.com',
  isVerified: true,
}

export const companyInfo: CompanyInfo = {
  name: 'مؤسسة التقوي لقطع الغيار',
  unifiedNumber: '123456789',
  commercialRegister: '1010123456',
  taxNumber: '300000000000003',
  nationalAddress: 'الرياض, السعودية',
  documents: [
    { kind: 'commercialRegister', url: '#' },
    { kind: 'taxRegister', url: '#' },
    { kind: 'nationalAddress', url: '#' },
  ],
}

/**
 * Registration no longer asks for an address, so a new trader has none: the cart asks for the
 * first one and saves it to the profile as the default; more are added from the profile.
 */
export const traderAddresses: TraderAddress[] = []

export const bankAccounts: BankAccount[] = [
  {
    id: 'bank-1',
    bankId: 'alrajhi',
    beneficiary: companyNamePlaceholder,
    iban: 'SA0000000000000000000000',
    status: 'approved',
    isDefault: true,
  },
  {
    id: 'bank-2',
    bankId: 'snb',
    beneficiary: companyNamePlaceholder,
    iban: 'SA0310000000000000000000',
    status: 'approved',
    isDefault: false,
    changeRejectionReason: {
      ar: 'الآيبان الجديد لا يخص المنشأة',
      en: 'The new IBAN does not belong to the company',
      ur: 'نیا آئی بین کمپنی کا نہیں ہے',
    },
  },
  {
    id: 'bank-3',
    bankId: 'riyad',
    beneficiary: companyNamePlaceholder,
    iban: 'SA2020000000000000000000',
    status: 'pending',
    isDefault: false,
  },
  {
    id: 'bank-4',
    bankId: 'alinma',
    beneficiary: companyNamePlaceholder,
    iban: 'SA0505000000000000000000',
    status: 'rejected',
    isDefault: false,
    rejectionReason: {
      ar: 'اسم المستفيد لا يطابق السجل التجاري',
      en: 'The beneficiary name does not match the commercial register',
      ur: 'وصول کنندہ کا نام کمرشل رجسٹر سے مطابقت نہیں رکھتا',
    },
  },
]

/** Wallet balances (Figma "المحفظة"): pending money is under review for a withdrawal request. */
export const walletBalances = {
  total: 200_000,
  pending: 200_000,
  withdrawable: 200_000,
}

/** System notes on wallet transactions, in every locale. */
const walletNotes = {
  withdrawal: { ar: 'سحب من المحفظة', en: 'Wallet withdrawal', ur: 'والیٹ سے رقم نکلوائی گئی' },
  purchase: { ar: 'دفع في عملية شراء', en: 'Purchase payment', ur: 'خریداری کی ادائیگی' },
  customerDeposit: {
    ar: 'ايداع مبلغ من العميل',
    en: 'Deposit from customer',
    ur: 'کسٹمر کی جانب سے رقم جمع',
  },
  returnAccepted: {
    ar: 'تم قبول ارجاع المنتج',
    en: 'Product return accepted',
    ur: 'پروڈکٹ کی واپسی منظور ہو گئی',
  },
} satisfies Record<string, LocalizedText>

function transaction(
  index: number,
  operation: WalletOperation,
  amount: number,
  note: LocalizedText | null,
  status: WalletStatus = 'accepted',
): WalletTransaction {
  return {
    id: `trx-${index}`,
    reference: '#12345',
    operation,
    amount,
    date: '2026-10-05',
    note,
    status,
  }
}

export const walletTransactions: WalletTransaction[] = [
  transaction(1, 'walletWithdrawal', -2000, walletNotes.withdrawal),
  transaction(2, 'returnRefund', 2000, walletNotes.purchase),
  transaction(3, 'returnRefund', 2000, walletNotes.customerDeposit),
  transaction(4, 'cardFee', -20, walletNotes.purchase),
  transaction(5, 'returnRefund', 2000, walletNotes.returnAccepted),
  transaction(6, 'deposit', 2000, walletNotes.purchase),
  transaction(7, 'purchase', -20, null),
  transaction(8, 'returnRefund', 2000, null),
  transaction(9, 'walletWithdrawal', -2000, null),
  transaction(10, 'withdrawal', 2000, null, 'rejected'),
]
