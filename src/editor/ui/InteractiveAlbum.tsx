// 增强版交互相册 - 支持手势操作的照片墙
import { useEffect, useState } from 'preact/hooks'
import { t } from '../i18n.ts'
import { run, type Ctx } from './common.tsx'
import { removePost } from '../commands.ts'
import { Icon } from './icons.tsx'

interface PhotoPost {
  id: string
  title: string
  createdAt: string
  imageIds: string[]
  kind: 'photo'
}

interface InteractiveAlbumProps {
  ctx: Ctx
  photos: PhotoPost[]
  onSelect: (photo: PhotoPost) => void
  onClose: () => void
}

export function InteractiveAlbum({ ctx, photos, onSelect, onClose }: InteractiveAlbumProps) {
  const [layout, setLayout] = useState<'grid' | 'masonry' | 'story'>('grid')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [dragging, setDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [touchMode, setTouchMode] = useState(false)

  const isTouchDevice = () => 'ontouchstart' in window || navigator.maxTouchPoints > 0

  useEffect(() => {
    if (isTouchDevice()) {
      setTouchMode(true)
      setLayout('story') // 触控设备默认故事模式
    }
  }, [])

  const handlePhotoClick = (photo: PhotoPost, e: MouseEvent | TouchEvent) => {
    if (selectedIds.has(photo.id)) {
      // 已选中则打开查看
      onSelect(photo)
    } else if (e.shiftKey || e.metaKey || e.ctrlKey) {
      // 多选
      const newSelected = new Set(selectedIds)
      newSelected.add(photo.id)
      setSelectedIds(newSelected)
    } else {
      // 单选
      setSelectedIds(new Set([photo.id]))
    }
  }

  const handleDragStart = (_photo: PhotoPost, e: MouseEvent | TouchEvent) => {
    if (touchMode && e instanceof TouchEvent) {
      setDragging(true)
      setDragStart({ x: e.touches[0].clientX, y: e.touches[0].clientY })
    }
  }

  const handleDragEnd = (photo: PhotoPost, e: MouseEvent | TouchEvent) => {
    if (dragging && touchMode) {
      setDragging(false)
      const endX = e instanceof TouchEvent ? e.changedTouches[0].clientX : (e as MouseEvent).clientX
      const deltaX = endX - dragStart.x
      
      if (Math.abs(deltaX) > 50) {
        // 滑动删除手势
        if (window.confirm(t('photo.deleteConfirm'))) {
          run(ctx, removePost(photo.id), t('photo.deleted'))
        }
      }
    }
  }

  const deleteSelected = () => {
    if (selectedIds.size === 0) return
    if (window.confirm(t('photo.deleteMultipleConfirm', { count: selectedIds.size }))) {
      selectedIds.forEach(id => run(ctx, removePost(id)))
      setSelectedIds(new Set())
    }
  }

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr)
    return date.toLocaleDateString(undefined, { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    })
  }

  const groupedByDate = () => {
    const groups: Record<string, PhotoPost[]> = {}
    photos.forEach(photo => {
      const date = new Date(photo.createdAt).toLocaleDateString()
      if (!groups[date]) groups[date] = []
      groups[date].push(photo)
    })
    return groups
  }

  return (
    <div class="interactive-album" data-touch={touchMode}>
      <div class="album-toolbar">
        <div class="album-layout-controls">
          <button 
            class={`btn ${layout === 'grid' ? 'active' : ''}`}
            onClick={() => setLayout('grid')}
            title={t('photo.layoutGrid')}
          >
            <Icon name="grid" size={16} />
          </button>
          <button 
            class={`btn ${layout === 'masonry' ? 'active' : ''}`}
            onClick={() => setLayout('masonry')}
            title={t('photo.layoutMasonry')}
          >
            <Icon name="columns" size={16} />
          </button>
          <button 
            class={`btn ${layout === 'story' ? 'active' : ''}`}
            onClick={() => setLayout('story')}
            title={t('photo.layoutStory')}
          >
            <Icon name="bookOpen" size={16} />
          </button>
        </div>

        <div class="album-actions">
          {selectedIds.size > 0 && (
            <button class="btn danger" onClick={deleteSelected}>
              {t('photo.deleteSelected', { count: selectedIds.size })}
            </button>
          )}
          <button class="btn" onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>

      {layout === 'story' ? (
        // 故事模式 - 时间线视图
        <div class="album-story">
          {Object.entries(groupedByDate()).map(([date, dayPhotos]) => (
            <div class="story-day">
              <h3 class="story-date">{date}</h3>
              <div class="story-photos">
                {dayPhotos.map(photo => (
                  <div 
                    class={`story-photo ${selectedIds.has(photo.id) ? 'selected' : ''}`}
                    onClick={(e) => handlePhotoClick(photo, e as MouseEvent)}
                    onTouchStart={(e) => handleDragStart(photo, e as TouchEvent)}
                    onTouchEnd={(e) => handleDragEnd(photo, e as TouchEvent)}
                  >
                    <div class="story-photo-frame">
                      <img 
                        src={`/asset/${photo.imageIds[0]}?thumb=200`} 
                        alt={photo.title}
                        loading="lazy"
                      />
                    </div>
                    <div class="story-photo-info">
                      <div class="story-photo-title">{photo.title}</div>
                      <div class="story-photo-time">
                        {new Date(photo.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        // 网格/瀑布流模式
        <div class={`album-${layout}`}>
          {photos.map(photo => (
            <div 
              class={`album-photo ${selectedIds.has(photo.id) ? 'selected' : ''}`}
              onClick={(e) => handlePhotoClick(photo, e as MouseEvent)}
              onTouchStart={(e) => handleDragStart(photo, e as TouchEvent)}
              onTouchEnd={(e) => handleDragEnd(photo, e as TouchEvent)}
              style={layout === 'masonry' ? { '--aspect': Math.random() * 0.5 + 0.8 } : {}}
            >
              <div class="album-photo-inner">
                <img 
                  src={`/asset/${photo.imageIds[0]}?thumb=300`} 
                  alt={photo.title}
                  loading="lazy"
                />
                <div class="album-photo-overlay">
                  <div class="album-photo-title">{photo.title}</div>
                  <div class="album-photo-date">{formatDate(photo.createdAt)}</div>
                </div>
                {selectedIds.has(photo.id) && (
                  <div class="album-photo-check">
                    <Icon name="checkCircle" size={24} />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {touchMode && (
        <div class="touch-hint">
          <Icon name="hand" size={20} />
          <span>{t('photo.touchHint')}</span>
        </div>
      )}
    </div>
  )
}