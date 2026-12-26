'use client'

import React, { useRef, useState } from 'react'
import Image from 'next/image'
import { Camera, Image as ImageIcon, Loader2, Trash2 } from 'lucide-react'
import { uploadOrCompressPhoto } from '@/lib/storage/photoUpload'
import { getErrorMessage } from '@/lib/utils/error'
import { useFeedback } from '@/components/ui/FeedbackProvider'

interface SideBySidePhotoProps {
  photoOutUrl?: string | null
  photoInUrl?: string | null
  onPhotoInChange?: (url: string) => void
  readOnly?: boolean
}

export function SideBySidePhoto({
  photoOutUrl,
  photoInUrl,
  onPhotoInChange,
  readOnly = false,
}: SideBySidePhotoProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const { showError, showToast } = useFeedback()

  const handleOpenCapture = () => {
    if (readOnly || !onPhotoInChange || uploading) return
    fileInputRef.current?.click()
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !onPhotoInChange) return

    setUploading(true)
    try {
      const result = await uploadOrCompressPhoto(file, 'inspection-photos', 'return')
      onPhotoInChange(result.url)
      if (result.storage === 'local-data-url') {
        showToast('ပြန်အပ်ဓာတ်ပုံကို စက်ထဲတွင် ချုံ့သိမ်းပြီးပါပြီ (Offline Ready)', 'info')
      } else {
        showToast('ပြန်အပ်ဓာတ်ပုံ တင်ပြီးပါပြီ', 'success')
      }
    } catch (err: unknown) {
      showError(getErrorMessage(err, 'ဓာတ်ပုံ သိမ်းရာတွင် အမှားဖြစ်ပေါ်ပါသည်'))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="grid grid-cols-2 gap-2 my-2">
      {!readOnly && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
      )}

      {/* Photo Out */}
      <div className="flex flex-col items-center p-2 rounded-xl border border-stone-200 bg-stone-50">
        <span className="text-[11px] font-semibold text-stone-600 font-myanmar mb-1">
          📤 ထုတ်ပေးစဉ် ဓာတ်ပုံ
        </span>
        {photoOutUrl ? (
          <Image
            src={photoOutUrl}
            alt="ထုတ်ပေးစဉ် ဓာတ်ပုံ"
            width={300}
            height={112}
            unoptimized
            className="w-full h-28 object-cover rounded-lg border border-stone-300 shadow-inner"
          />
        ) : (
          <div className="w-full h-28 flex flex-col items-center justify-center bg-stone-100 rounded-lg text-stone-400">
            <ImageIcon className="w-6 h-6 mb-1" />
            <span className="text-[10px] font-myanmar">ဓာတ်ပုံမရှိပါ</span>
          </div>
        )}
      </div>

      {/* Photo In */}
      <div className="flex flex-col items-center p-2 rounded-xl border border-amber-200 bg-amber-50/50">
        <span className="text-[11px] font-semibold text-amber-900 font-myanmar mb-1">
          📥 ပြန်အပ်စဉ် ဓာတ်ပုံ
        </span>
        {photoInUrl ? (
          <div className="relative w-full">
            <Image
              src={photoInUrl}
              alt="ပြန်အပ်စဉ် ဓာတ်ပုံ"
              width={300}
              height={112}
              unoptimized
              className="w-full h-28 object-cover rounded-lg border border-amber-300 shadow-inner"
            />
            {!readOnly && (
              <div className="absolute bottom-1 right-1 flex items-center gap-1">
                <button
                  type="button"
                  disabled={uploading}
                  onClick={handleOpenCapture}
                  className="bg-amber-700/90 hover:bg-amber-800 text-white px-1.5 py-1 rounded-md text-[10px] flex items-center space-x-1 disabled:opacity-60"
                >
                  {uploading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Camera className="w-3 h-3" />
                  )}
                  <span className="font-myanmar">အသစ်ရိုက်</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPhotoInChange?.('')}
                  aria-label="ဓာတ်ပုံဖျက်ရန်"
                  className="bg-red-700/90 hover:bg-red-800 text-white p-1 rounded-md"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="w-full h-28 flex flex-col items-center justify-center bg-amber-100/60 rounded-lg border-2 border-dashed border-amber-300">
            {!readOnly ? (
              <button
                type="button"
                disabled={uploading}
                onClick={handleOpenCapture}
                className="flex flex-col items-center text-amber-800 active:scale-95 transition disabled:opacity-60"
              >
                {uploading ? (
                  <Loader2 className="w-6 h-6 mb-1 text-amber-600 animate-spin" />
                ) : (
                  <Camera className="w-6 h-6 mb-1 text-amber-600" />
                )}
                <span className="text-[10px] font-bold font-myanmar">
                  {uploading ? 'သိမ်းနေသည်...' : 'ဓာတ်ပုံ ရိုက်ကူးမည်'}
                </span>
              </button>
            ) : (
              <span className="text-[10px] text-stone-400 font-myanmar">
                ဓာတ်ပုံမရှိပါ
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
