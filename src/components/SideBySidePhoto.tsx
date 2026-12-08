'use client'

import React from 'react'
import Image from 'next/image'
import { Camera, Image as ImageIcon } from 'lucide-react'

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
  const handleSimulatedCapture = () => {
    if (readOnly || !onPhotoInChange) return
    // In low-bandwidth environment, users can input URL or snap a local picture
    const sampleReturnPhotos = [
      'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=600&q=80',
      'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=600&q=80',
    ]
    const chosen = sampleReturnPhotos[Math.floor(Math.random() * sampleReturnPhotos.length)]
    onPhotoInChange(chosen)
  }

  return (
    <div className="grid grid-cols-2 gap-2 my-2">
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
              <button
                type="button"
                onClick={handleSimulatedCapture}
                className="absolute bottom-1 right-1 bg-amber-700/80 hover:bg-amber-800 text-white p-1 rounded-md text-[10px] flex items-center space-x-1"
              >
                <Camera className="w-3 h-3" />
                <span className="font-myanmar">အသစ်ရိုက်</span>
              </button>
            )}
          </div>
        ) : (
          <div className="w-full h-28 flex flex-col items-center justify-center bg-amber-100/60 rounded-lg border-2 border-dashed border-amber-300">
            {!readOnly ? (
              <button
                type="button"
                onClick={handleSimulatedCapture}
                className="flex flex-col items-center text-amber-800 active:scale-95 transition"
              >
                <Camera className="w-6 h-6 mb-1 text-amber-600" />
                <span className="text-[10px] font-bold font-myanmar">
                  ဓာတ်ပုံ ရိုက်ကူးမည်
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
