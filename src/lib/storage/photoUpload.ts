import { supabase, isSupabaseConfigured } from '@/lib/supabase/client'

export type PhotoBucket = 'inspection-photos' | 'item-photos'

export interface UploadPhotoResult {
  url: string
  storage: 'supabase' | 'local-data-url'
}

const DEFAULT_MAX_DIMENSION = 960
const DEFAULT_JPEG_QUALITY = 0.72

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result)
      } else {
        reject(new Error('ဖိုင်ဖတ်မရပါ'))
      }
    }
    reader.onerror = () => reject(new Error('ဓာတ်ပုံဖတ်ရှုရာတွင် အမှားဖြစ်ပေါ်ပါသည်'))
    reader.readAsDataURL(file)
  })
}

async function compressImageToJpeg(
  file: File,
  maxDimension = DEFAULT_MAX_DIMENSION,
  quality = DEFAULT_JPEG_QUALITY
): Promise<{ blob: Blob; dataUrl: string }> {
  const sourceDataUrl = await readFileAsDataUrl(file)

  return new Promise((resolve, reject) => {
    const img = new window.Image()
    img.onload = () => {
      let { width, height } = img
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width)
          width = maxDimension
        } else {
          width = Math.round((width * maxDimension) / height)
          height = maxDimension
        }
      }

      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('ဓာတ်ပုံချုံ့ရန် Canvas မရရှိနိုင်ပါ'))
        return
      }

      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(img, 0, 0, width, height)

      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve({ blob, dataUrl })
          } else {
            resolve({ blob: file, dataUrl })
          }
        },
        'image/jpeg',
        quality
      )
    }
    img.onerror = () => reject(new Error('ဓာတ်ပုံဖွင့်မရပါ — JPEG/PNG/WebP ဖိုင်ရွေးပါ'))
    img.src = sourceDataUrl
  })
}

function buildSafeObjectPath(prefix: string): string {
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'photo'
  const randomSuffix =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  return `${safePrefix}/${Date.now()}-${randomSuffix}.jpg`
}

/**
 * Compresses a selected/captured image to a small JPEG, attempts upload to
 * Supabase Storage when online, and falls back to the compressed data URL so
 * staff can always attach inspection photos offline or under anon RLS limits.
 */
export async function uploadOrCompressPhoto(
  file: File,
  bucket: PhotoBucket = 'inspection-photos',
  prefix = 'rental'
): Promise<UploadPhotoResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('ဓာတ်ပုံဖိုင် (Image) သာ ရွေးချယ်နိုင်ပါသည်')
  }

  const { blob, dataUrl } = await compressImageToJpeg(file)

  const isBrowserOnline = typeof navigator === 'undefined' || navigator.onLine
  if (isSupabaseConfigured() && isBrowserOnline) {
    try {
      const objectPath = buildSafeObjectPath(prefix)
      const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(objectPath, blob, {
          contentType: 'image/jpeg',
          upsert: false,
        })

      if (!uploadError) {
        const { data } = supabase.storage.from(bucket).getPublicUrl(objectPath)
        if (data?.publicUrl) {
          return { url: data.publicUrl, storage: 'supabase' }
        }
      } else {
        console.warn('[photoUpload] Storage upload skipped, falling back to inline image:', uploadError.message)
      }
    } catch (err) {
      console.warn('[photoUpload] Storage upload failed, falling back to inline image:', err)
    }
  }

  return { url: dataUrl, storage: 'local-data-url' }
}
