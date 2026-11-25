import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-4 space-y-4">
      <h2 className="text-2xl font-bold text-amber-900 font-myanmar">
        စာမျက်နှာ ရှာမတွေ့ပါ (၄၀၄)
      </h2>
      <p className="text-xs text-stone-500 font-myanmar">
        သင်ရှာဖွေနေသော စာမျက်နှာ မရှိပါ သို့မဟုတ် ရွှေ့ပြောင်းသွားပါပြီ။
      </p>
      <Link
        href="/"
        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs font-myanmar shadow"
      >
        ပင်မစာမျက်နှာသို့ ပြန်သွားမည်
      </Link>
    </div>
  )
}
