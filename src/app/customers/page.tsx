'use client'

import React, { useEffect, useState } from 'react'
import { useApp } from '@/context/AppContext'
import { mm } from '@/lib/i18n/mm'
import { customersDal } from '@/lib/dal/customers'
import { rentalsDal } from '@/lib/dal/rentals'
import { Customer, Rental } from '@/types/database'
import {
  Search,
  Phone,
  ShieldAlert,
  Plus,
  User,
  History,
  X,
  Flag,
  MapPin,
} from 'lucide-react'

export default function CustomersPage() {
  const { formatCurrency, formatDate, formatNumber } = useApp()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [rentals, setRentals] = useState<Rental[]>([])
  const [searchPhone, setSearchPhone] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)

  // Add customer modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [phone2, setPhone2] = useState('')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')

  const loadData = async () => {
    const [cData, rData] = await Promise.all([
      customersDal.getCustomers(),
      rentalsDal.getRentals(),
    ])
    setCustomers(cData)
    setRentals(rData)
    if (!selectedCustomer && cData.length > 0) {
      setSelectedCustomer(cData[0])
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name || !phone) return

    const created = await customersDal.createCustomer({
      name: name.trim(),
      phone: phone.trim(),
      phone2: phone2.trim() || null,
      address: address.trim() || null,
      notes: notes.trim() || null,
      flagged: false,
    })

    setIsAddModalOpen(false)
    setName('')
    setPhone('')
    setPhone2('')
    setAddress('')
    setNotes('')
    await loadData()
    setSelectedCustomer(created)
  }

  const handleToggleFlag = async (id: string) => {
    await customersDal.toggleFlagCustomer(id, 'ဆိုင်ဝန်ထမ်းမှ မှတ်တမ်းအမှတ်အသား ပြောင်းလဲခဲ့သည်')
    await loadData()
    if (selectedCustomer?.id === id) {
      setSelectedCustomer({ ...selectedCustomer, flagged: !selectedCustomer.flagged })
    }
  }

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(searchPhone.toLowerCase()) ||
      c.phone.includes(searchPhone) ||
      (c.phone2 && c.phone2.includes(searchPhone))
  )

  // Customer's rental history
  const customerRentals = selectedCustomer
    ? rentals.filter((r) => r.customer_id === selectedCustomer.id)
    : []

  return (
    <div className="space-y-4 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-stone-900 font-myanmar">
            {mm.customers.title}
          </h2>
          <p className="text-xs text-stone-500 font-myanmar">
            မှတ်တမ်းဝင်ဖောက်သည်: {formatNumber(customers.length)} ဦး
          </p>
        </div>
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1 shadow active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
          <span className="font-myanmar">ဖောက်သည်အသစ်</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative bg-white rounded-xl border border-stone-200 shadow-sm">
        <Search className="w-4 h-4 absolute left-3 top-3 text-stone-400" />
        <input
          type="text"
          placeholder="ဖုန်းနံပါတ် သို့မဟုတ် အမည်ဖြင့် ရှာပါ..."
          value={searchPhone}
          onChange={(e) => setSearchPhone(e.target.value)}
          className="w-full pl-9 pr-3 py-2 text-xs rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 font-myanmar"
        />
      </div>

      <div className="grid md:grid-cols-5 gap-3">
        {/* Customer List (Left 2 cols) */}
        <div className="md:col-span-2 space-y-2 max-h-96 md:max-h-[500px] overflow-y-auto pr-1">
          {filteredCustomers.map((c) => {
            const isSelected = selectedCustomer?.id === c.id

            return (
              <div
                key={c.id}
                onClick={() => setSelectedCustomer(c)}
                className={`p-3 rounded-xl border cursor-pointer transition ${
                  isSelected
                    ? 'border-amber-600 bg-amber-50/90 shadow-sm'
                    : 'border-stone-200 bg-white hover:bg-stone-50'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-2">
                    <div className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-stone-600">
                      <User className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-stone-900 font-myanmar">
                        {c.name}
                      </h4>
                      <p className="text-[11px] text-stone-500 font-sans">{c.phone}</p>
                    </div>
                  </div>

                  {c.flagged && (
                    <span className="p-1 rounded-md bg-red-100 text-red-700 font-myanmar" title="သတိပြုရမည့် ဖောက်သည်">
                      <ShieldAlert className="w-4 h-4 text-red-600" />
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        {/* Selected Customer Details & History (Right 3 cols) */}
        <div className="md:col-span-3">
          {selectedCustomer ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm space-y-4">
              {/* Profile Card */}
              <div className="flex items-start justify-between border-b pb-3">
                <div>
                  <div className="flex items-center space-x-2">
                    <h3 className="text-base font-bold text-stone-900 font-myanmar">
                      {selectedCustomer.name}
                    </h3>
                    {selectedCustomer.flagged && (
                      <span className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold font-myanmar">
                        သတိပြုရန်
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center space-x-2 text-xs text-stone-600 font-sans">
                    <a
                      href={`tel:${selectedCustomer.phone}`}
                      className="flex items-center space-x-1 text-emerald-700 font-semibold hover:underline"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>{selectedCustomer.phone}</span>
                    </a>
                    {selectedCustomer.phone2 && (
                      <span>• {selectedCustomer.phone2}</span>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => handleToggleFlag(selectedCustomer.id)}
                  className={`p-1.5 rounded-lg border text-xs font-myanmar flex items-center space-x-1 active:scale-95 transition ${
                    selectedCustomer.flagged
                      ? 'bg-stone-100 text-stone-700 border-stone-300'
                      : 'bg-red-50 text-red-700 border-red-300'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{selectedCustomer.flagged ? 'Flag ဖြုတ်မည်' : 'Flag မှတ်မည်'}</span>
                </button>
              </div>

              {selectedCustomer.address && (
                <div className="flex items-start space-x-1.5 text-xs text-stone-600 font-myanmar">
                  <MapPin className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                  <span>{selectedCustomer.address}</span>
                </div>
              )}

              {selectedCustomer.notes && (
                <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200 text-xs text-stone-700 font-myanmar">
                  <span className="font-semibold text-stone-500">မှတ်ချက်: </span>
                  {selectedCustomer.notes}
                </div>
              )}

              {/* Rental History */}
              <div className="space-y-2 pt-1">
                <h4 className="text-xs font-bold text-stone-800 font-myanmar flex items-center space-x-1.5">
                  <History className="w-4 h-4 text-amber-600" />
                  <span>{mm.customers.rentalHistory} ({formatNumber(customerRentals.length)} ကြိမ်)</span>
                </h4>

                {customerRentals.length === 0 ? (
                  <p className="text-xs text-stone-400 font-myanmar py-2">
                    {mm.customers.noHistory}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {customerRentals.map((r) => (
                      <div
                        key={r.id}
                        className="bg-stone-50 p-2.5 rounded-xl border border-stone-200 text-xs space-y-1"
                      >
                        <div className="flex justify-between items-center font-myanmar">
                          <span className="font-semibold">
                            {formatDate(r.pickup_date)} မှ {formatDate(r.return_date)} အထိ
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              r.status === 'returned'
                                ? 'bg-emerald-100 text-emerald-800'
                                : r.status === 'cancelled'
                                ? 'bg-stone-200 text-stone-600'
                                : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {mm.rentalStatus[r.status] || r.status}
                          </span>
                        </div>
                        <div className="flex justify-between text-stone-500 text-[11px] font-myanmar">
                          <span>ငှားရမ်းခ: {formatCurrency(r.rental_fee)}</span>
                          <span>စပေါ်ငွေ: {formatCurrency(r.deposit_amount)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-xs text-stone-400 font-myanmar">
              ဖောက်သည်တစ်ဦး ရွေးချယ်ပါ
            </div>
          )}
        </div>
      </div>

      {/* Add Customer Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="text-base font-bold text-stone-900 font-myanmar">
                {mm.actions.addNewCustomer}
              </h3>
              <button onClick={() => setIsAddModalOpen(false)}>
                <X className="w-5 h-5 text-stone-500" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.customers.customerName} *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-lg font-myanmar"
                  placeholder="ဖောက်သည်အမည်"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">
                    {mm.customers.phone} *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full mt-1 p-2 border rounded-lg font-sans"
                    placeholder="09..."
                  />
                </div>
                <div>
                  <label className="font-semibold text-stone-700 font-myanmar">
                    {mm.customers.phone2}
                  </label>
                  <input
                    type="tel"
                    value={phone2}
                    onChange={(e) => setPhone2(e.target.value)}
                    className="w-full mt-1 p-2 border rounded-lg font-sans"
                    placeholder="ရွေးချယ်နိုင်သည်"
                  />
                </div>
              </div>

              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.customers.address}
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-lg font-myanmar"
                  placeholder="ဟင်္သာတမြို့နယ်တွင်း လိပ်စာ"
                />
              </div>

              <div>
                <label className="font-semibold text-stone-700 font-myanmar">
                  {mm.customers.notes}
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full mt-1 p-2 border rounded-lg font-myanmar"
                  rows={2}
                />
              </div>

              <div className="flex space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 py-2 border rounded-xl font-myanmar hover:bg-stone-50"
                >
                  {mm.actions.cancel}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl font-myanmar shadow"
                >
                  {mm.actions.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
