'use client'

import React, { useRef, useState } from 'react'
import Image from 'next/image'
import { Camera, Link2, Loader2, Trash2 } from 'lucide-react'
import { PhotoBucket, uploadOrCompressPhoto } from '@/lib/storage/photoUpload'
import { getErrorMessage } from '@/lib/utils/error'
import { useFeedback } from '@/components/ui/FeedbackProvider'

interface PhotoUploadInputProps {
  value: string
  onChange: (url: string) => void
  bucket?: PhotoBucket
  prefix?: string
  label?: string
  placeholder?: string
  compact?: boolean
}

export function PhotoUploadInput({
  value,
  onChange,
  bucket = 'inspection-photos',
  prefix = 'item',
  label,
  placeholder = 'ဓာတ်ပုံ URL (ရွေးချယ်နိုင်သည်)',
  compact = true,
}: PhotoUploadInputProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [showUrlField, setShowUrlField] = useState(false)
  const { showError, showToast } = useFeedback()

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setUploading(true)
    try {
      const result = await uploadOrCompressPhoto(file, bucket, prefix)
      onChange(result.url)
      if (result.storage === 'local-data-url') {
        showToast('ဓာတ်ပုံကို စက်ထဲတွင် ချုံ့သိမ်းပြီးပါပြီ (Offline Ready)', 'info')
      } else {
        showToast('ဓာတ်ပုံ တင်ပြီးပါပြီ', 'success')
      }
    } catch (err: unknown) {
      showError(getErrorMessage(err, 'ဓာတ်ပုံ တင်ရာတွင် အမှားဖြစ်ပေါ်ပါသည်'))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className={compact ? 'flex flex-col gap-1.5 w-full' : 'space-y-2 w-full'}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileSelected}
        className="hidden"
      />

      <div className="flex items-center gap-2">
        {label && (
          <span className="font-sans font-bold text-xs text-stone-800 shrink-0 min-w-[64px]">
            {label}
          </span>
        )}

        {value ? (
          <div className="relative w-12 h-12 rounded-lg overflow-hidden border border-stone-300 shrink-0 bg-stone-100">
            <Image
              src={value}
              alt={label || 'ဓာတ်ပုံ'}
              fill
              unoptimized
              className="object-cover"
            />
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5 flex-1 justify-end">
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold font-myanmar flex items-center gap-1 active:scale-95 transition disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Camera className="w-3.5 h-3.5" />
            )}
            <span>{value ? 'အသစ်ရိုက်' : 'ဓာတ်ပုံရိုက်'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowUrlField((prev) => !prev)}
            className="px-2 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-100 text-stone-700 text-[11px] font-myanmar flex items-center gap-1 active:scale-95 transition"
            title="ဓာတ်ပုံ URL ထည့်ရန်"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>URL</span>
          </button>

          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 active:scale-95 transition"
              title="ဓာတ်ပုံ ဖျက်ရန်"
              aria-label="ဓာတ်ပုံ ဖျက်ရန်"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {showUrlField && (
        <input
          type="url"
          placeholder={placeholder}
          value={value.startsWith('data:') ? '' : value}
          onChange={(e) => onChange(e.target.value)}
          className="p-1.5 border border-stone-300 rounded-lg text-xs w-full bg-white"
        />
      )}
    </div>
  )
}
