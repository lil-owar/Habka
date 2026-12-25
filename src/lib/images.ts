import { store, Asset } from './api'

// WebP is converted to PNG on the way in so every export format can use it.
export async function importImage(projectId: string, file: File, reference = false): Promise<Asset> {
  const bitmap = await createImageBitmap(file)
  const { width, height } = bitmap
  let blob: Blob = file
  if (file.type === 'image/webp') {
    const canvas = new OffscreenCanvas(width, height)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0)
    blob = await canvas.convertToBlob({ type: 'image/png' })
  }
  bitmap.close()
  return store.importAsset({ projectId, bytes: await blob.arrayBuffer(), name: file.name, width, height, reference })
}

export function pickImages(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = Object.assign(document.createElement('input'), { type: 'file', multiple: true, accept: 'image/png,image/jpeg,image/gif,image/webp' })
    input.onchange = () => resolve([...(input.files ?? [])])
    input.click()
  })
}
