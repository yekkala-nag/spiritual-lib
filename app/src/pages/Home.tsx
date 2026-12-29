import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowUpDown,
  BookMarked,
  Download,
  BookOpen,
  Bookmark,
  CheckCircle2,
  LibraryBig,
  Loader2,
  NotebookPen,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Trash2,
  Undo2,
  ExternalLink,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react'

import { fetchRemoteBooks, fetchRemoteShelf, syncRemoteShelf } from '@/lib/library-store'
import { useBookPreview } from '@/hooks/use-book-preview'
import { BookPreview } from '@/components/BookPreview'
import type { Book, NoteItem } from '@/types/library'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

type ProgressFilter = 'all' | 'unread' | 'reading' | 'finished'
type SortOption = 'featured' | 'rating' | 'title' | 'newest' | 'oldest'

const PROGRESS_FILTERS: { value: ProgressFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'reading', label: 'Reading' },
  { value: 'finished', label: 'Finished' },
]

function IconAction({
  label,
  children,
  onClick,
  href,
  active = false,
}: {
  label: string
  children: ReactNode
  onClick?: () => void
  href?: string
  active?: boolean
}) {
  const className = `flex h-10 w-10 shrink-0 items-center justify-center border transition sm:h-8 sm:w-8 ${
    active
      ? 'border-[#C9A227] bg-[#C9A227]/15 text-[#E8C87A]'
      : 'border-[#C9A227]/25 text-[#B0A99D] hover:border-[#C9A227]/60 hover:text-[#E8C87A]'
  }`

  if (href) {
    return (
      <a href={href} download title={label} aria-label={label} className={className}>
        {children}
      </a>
    )
  }

  return (
    <button type="button" onClick={onClick} title={label} aria-label={label} className={className}>
      {children}
    </button>
  )
}

const BOOKS: Book[] = [
  {
    id: 'the-serpent-power',
    title: 'The Serpent Power',
    author: 'Arthur Avalon (Sir John Woodroffe)',
    genre: 'Spirituality',
    year: 1924,
    pages: 740,
    rating: 4.9,
    description: 'The seminal treatise on Kundalini Yoga, translating the Sat-Chakra-Nirupana and Paduka-Panchaka with rich commentaries and inline sacred plates.',
    cover: 'linear-gradient(145deg, #042f2e 0%, #0d9488 48%, #99f6e4 100%)',
    accent: '#0d9488',
    readerUrl: '/the-serpent-power.html',
  },
  {
    id: 'ponder-on-this',
    title: 'Ponder on This',
    author: 'Alice A. Bailey & The Tibetan',
    genre: 'Spirituality',
    year: 1950,
    pages: 544,
    rating: 4.9,
    description: 'A compilation from the writings of Alice A. Bailey and the Tibetan Master Djwhal Khul on discipleship, meditation, service, and the spiritual path.',
    cover: 'linear-gradient(145deg, #123c3c 0%, #4a8585 52%, #d9f0ee 100%)',
    accent: '#4a8585',
    readerUrl: '/ponder-on-this.html',
  },
  {
    id: 'the-shape-of-things-to-come',
    title: 'The Shape of Things to Come',
    author: 'H. G. Wells',
    genre: 'Fiction',
    year: 1933,
    pages: 350,
    rating: 4.6,
    description: 'H. G. Wells’ future-history framed as Dr. Philip Raven’s dream book, tracing the collapse of the old order and the emergence of a world state.',
    cover: 'linear-gradient(145deg, #111827 0%, #334155 48%, #93c5fd 100%)',
    accent: '#93c5fd',
    readerUrl: '/the-shape-of-things-to-come.html',
  },
  {
    id: 'hp-blavatsky-the-light-bringer',
    title: 'H. P. Blavatsky: The Light-Bringer',
    author: 'Geoffrey A. Barborka',
    genre: 'Spirituality',
    year: 1970,
    pages: 76,
    rating: 4.8,
    description: 'The 1970 Blavatsky Lecture — Geoffrey A. Barborka’s portrait of Helena Petrovna Blavatsky, her life, her mission, and the founding of the Theosophical Society.',
    cover: 'linear-gradient(145deg, #2b1a3d 0%, #6d4a8f 48%, #e9d5ff 100%)',
    accent: '#6d4a8f',
    readerUrl: '/hp-blavatsky-the-light-bringer.html',
  },
  {
    id: 'mahatma-letters',
    title: 'The Mahatma Letters to A. P. Sinnett',
    author: 'A. Trevor Barker (compiler)',
    genre: 'Spirituality',
    year: 1923,
    pages: 650,
    rating: 4.9,
    description: 'The private letters written between 1880 and 1890 by the Mahatmas Koot Hoomi and Morya to A. P. Sinnett and A. O. Hume — transcribed and compiled by A. Trevor Barker.',
    cover: 'linear-gradient(145deg, #3d2b12 0%, #a67c2e 52%, #f5e6c4 100%)',
    accent: '#a67c2e',
    readerUrl: '/mahatma-letters.html',
  },
  {
    id: 'thought-forms',
    title: 'Thought-Forms',
    author: 'Annie Besant & C. W. Leadbeater',
    genre: 'Spirituality',
    year: 1901,
    pages: 46,
    rating: 4.7,
    description: 'Besant and Leadbeater’s clairvoyant study of how thoughts and emotions take shape and colour in the subtle worlds, with the classic illustrated plates.',
    cover: 'linear-gradient(145deg, #3f1d38 0%, #c1567b 52%, #f7e8ef 100%)',
    accent: '#c1567b',
    readerUrl: '/thought-forms.html',
  },
  {
    id: 'wisdom-of-the-heavens',
    title: 'Wisdom of the Heavens',
    author: 'Master E.K. (Kulapati E. Krishnamacharya)',
    genre: 'Spirituality',
    year: 1987,
    pages: 151,
    rating: 4.8,
    description: 'Master E.K.’s eleven-chapter guide to spiritual astrology — the astrology of the scriptures, the validity of the zodiac, the measures of time, and the principles governed by the planets.',
    cover: 'linear-gradient(145deg, #0c1445 0%, #2b4c8c 52%, #ffd97a 100%)',
    accent: '#2b4c8c',
    readerUrl: '/wisdom-of-the-heavens.html',
  },
  {
    id: 'the-divine-plan',
    title: 'The Divine Plan (Excerpt)',
    author: 'Geoffrey A. Barborka',
    genre: 'Spirituality',
    year: 1961,
    pages: 49,
    rating: 4.7,
    description: 'Chapters IX–X of Barborka’s The Divine Plan — the Doctrine of the Rounds and the After-Death States — as a full text edition, with the original diagrams preserved.',
    cover: 'linear-gradient(145deg, #1a2332 0%, #4a6fa5 52%, #d4e2f5 100%)',
    accent: '#4a6fa5',
    readerUrl: '/the-divine-plan.html',
  },
  {
    id: 'power-of-now',
    title: 'The Power of Now',
    author: 'Eckhart Tolle',
    genre: 'Spirituality',
    year: 1997,
    pages: 242,
    rating: 4.8,
    description: 'Eckhart Tolle’s modern classic on spiritual awakening — leaving identification with the mind, entering the present moment, and living from presence.',
    cover: 'linear-gradient(145deg, #14261d 0%, #2e7d5b 52%, #cfe8dc 100%)',
    accent: '#2e7d5b',
    readerUrl: '/power-of-now.html',
  },
  {
    id: 'a-new-earth',
    title: 'A New Earth',
    author: 'Eckhart Tolle',
    genre: 'Spirituality',
    year: 2005,
    pages: 189,
    rating: 4.8,
    description: 'Tolle’s follow-up to The Power of Now — the flowering of human consciousness, the anatomy of the ego and the pain-body, and awakened living as the seed of a new earth.',
    cover: 'linear-gradient(145deg, #101d2b 0%, #2b6cb0 52%, #cfe3f5 100%)',
    accent: '#2b6cb0',
    readerUrl: '/a-new-earth.html',
  },
  {
    id: 'shape-of-things-study-companion',
    title: 'The Shape of Things to Come — Topic Consolidation',
    author: 'H. G. Wells',
    genre: 'Study Guide',
    year: 1933,
    pages: 6,
    rating: 4.5,
    description: 'A complete topic consolidation of Wells’ future-history — structure, themes, and predictions organized as study notes.',
    cover: 'linear-gradient(145deg, #14251c 0%, #3f6b4f 52%, #cfe8d8 100%)',
    accent: '#3f6b4f',
    readerUrl: '/shape-of-things-study-companion.html',
  },
  {
    id: 'the-ocean-of-theosophy',
    title: 'The Ocean of Theosophy',
    author: 'William Q. Judge',
    genre: 'Spirituality',
    year: 1893,
    pages: 215,
    rating: 4.9,
    description: 'William Q. Judge’s lucid classic — the complete 1893 text: the Masters, the Earth Chain, the septenary constitution of man, reincarnation, karma, devachan, cycles, and psychic laws.',
    cover: 'linear-gradient(145deg, #0b2e4f 0%, #1e6f8e 52%, #bfe8f0 100%)',
    accent: '#1e6f8e',
    readerUrl: '/the-ocean-of-theosophy.html',
  },
  {
    id: 'the-ancient-wisdom',
    title: 'The Ancient Wisdom',
    author: 'Annie Besant',
    genre: 'Spirituality',
    year: 1897,
    pages: 434,
    rating: 4.8,
    description: 'Annie Besant’s clear outline of the Ancient Wisdom — the planes of nature, kamaloka, devachan, reincarnation, karma, and the building of a cosmos.',
    cover: 'linear-gradient(145deg, #10321f 0%, #2f7a4f 52%, #d9f2e2 100%)',
    accent: '#2f7a4f',
    readerUrl: '/the-ancient-wisdom.html',
  },
  {
    id: 'man-visible-and-invisible',
    title: 'Man Visible and Invisible',
    author: 'C. W. Leadbeater',
    genre: 'Spirituality',
    year: 1902,
    pages: 150,
    rating: 4.8,
    description: 'Leadbeater’s clairvoyant study of the human aura and subtle bodies, with the celebrated colour plates of the astral and mental bodies.',
    cover: 'linear-gradient(145deg, #33134d 0%, #7a3fa0 45%, #f2b8c6 100%)',
    accent: '#7a3fa0',
    readerUrl: '/man-visible-and-invisible.html',
  },
  {
    id: 'the-secret-teachings-of-all-ages',
    title: 'The Secret Teachings of All Ages',
    author: 'Manly P. Hall',
    genre: 'Spirituality',
    year: 1928,
    pages: 1655,
    rating: 4.9,
    description: 'Manly P. Hall’s monumental encyclopedia of esoteric wisdom — mysteries, symbolism, alchemy, and the secret doctrines of antiquity, with over 200 original illustrations.',
    cover: 'linear-gradient(145deg, #2b0f0f 0%, #7a2a1e 50%, #e8c88a 100%)',
    accent: '#7a2a1e',
    readerUrl: '/the-secret-teachings-of-all-ages.html',
  },
  {
    id: 'the-inner-life',
    title: 'The Inner Life',
    author: 'C. W. Leadbeater',
    genre: 'Spirituality',
    year: 1910,
    pages: 1071,
    rating: 4.7,
    description: 'Leadbeater’s Adyar talks on the inner side of the spiritual life — the Great Ones, religion, the theosophical attitude, and the unseen worlds.',
    cover: 'linear-gradient(145deg, #1d1b4b 0%, #5451a8 52%, #dcd9f7 100%)',
    accent: '#5451a8',
    readerUrl: '/the-inner-life.html',
  },
  {
    id: 'secret-doctrine-vol-1',
    title: 'The Secret Doctrine — Vol. I: Cosmogenesis',
    author: 'H. P. Blavatsky',
    genre: 'Secret Doctrine',
    year: 1888,
    pages: 1491,
    rating: 4.9,
    description: 'Volume I of Blavatsky’s masterwork — Cosmogenesis: the stanzas of Dzyan, the evolution of the cosmos, and the symbolism of world scriptures, with original diagrams.',
    cover: 'linear-gradient(145deg, #12082b 0%, #43287a 50%, #c9a86a 100%)',
    accent: '#43287a',
    readerUrl: '/secret-doctrine-vol-1.html',
  },
  {
    id: 'secret-doctrine-vol-2',
    title: 'The Secret Doctrine — Vol. II: Anthropogenesis',
    author: 'H. P. Blavatsky',
    genre: 'Secret Doctrine',
    year: 1888,
    pages: 1812,
    rating: 4.9,
    description: 'Volume II — Anthropogenesis: the stanzas on the evolution of humanity, the Root-Races, and the esoteric history of man and the earth.',
    cover: 'linear-gradient(145deg, #0f2027 0%, #2c5364 55%, #d8c3a5 100%)',
    accent: '#2c5364',
    readerUrl: '/secret-doctrine-vol-2.html',
  },
  {
    id: 'secret-doctrine-vol-3',
    title: 'The Secret Doctrine — Vol. III',
    author: 'H. P. Blavatsky',
    genre: 'Secret Doctrine',
    year: 1897,
    pages: 1137,
    rating: 4.8,
    description: 'The posthumous third volume — further esoteric teachings, commentaries on Eastern scriptures, occult science, and the mystery-language of the initiates.',
    cover: 'linear-gradient(145deg, #1f0a0a 0%, #6b2d5c 50%, #e0bfb0 100%)',
    accent: '#6b2d5c',
    readerUrl: '/secret-doctrine-vol-3.html',
  },
  {
    id: 'clairvoyance',
    title: 'Clairvoyance',
    author: 'C. W. Leadbeater',
    genre: 'Spirituality',
    year: 1899,
    pages: 203,
    rating: 4.7,
    description: 'Leadbeater’s concise manual on clairvoyance — what it is, the kinds of clear-seeing, and how the faculty may be developed safely and sensibly.',
    cover: 'linear-gradient(145deg, #101d42 0%, #3a6ea5 55%, #c9dcef 100%)',
    accent: '#3a6ea5',
    readerUrl: '/clairvoyance.html',
  },
  {
    id: 'isis-unveiled',
    title: 'Isis Unveiled',
    author: 'H. P. Blavatsky',
    genre: 'Spirituality',
    year: 1877,
    pages: 2787,
    rating: 4.9,
    description: 'Blavatsky’s first great work — a master-key to the mysteries of ancient and modern science and theology, with the original symbolic illustrations.',
    cover: 'linear-gradient(145deg, #2b1608 0%, #8a5a2a 50%, #f0d9a8 100%)',
    accent: '#8a5a2a',
    readerUrl: '/isis-unveiled.html',
  },
  {
    id: 'the-key-to-theosophy',
    title: 'The Key to Theosophy',
    author: 'H. P. Blavatsky',
    genre: 'Spirituality',
    year: 1889,
    pages: 405,
    rating: 4.8,
    description: 'Blavatsky’s classic question-and-answer exposition — the Theosophical Society, its teachings, karma, reincarnation, and the nature of man.',
    cover: 'linear-gradient(145deg, #0d2818 0%, #1e6f5c 55%, #cde8d8 100%)',
    accent: '#1e6f5c',
    readerUrl: '/the-key-to-theosophy.html',
  },
  {
    id: 'the-voice-of-the-silence',
    title: 'The Voice of the Silence',
    author: 'H. P. Blavatsky',
    genre: 'Spirituality',
    year: 1889,
    pages: 67,
    rating: 4.9,
    description: 'The beloved devotional classic translated from the Book of the Golden Precepts — three fragments on the path of the heart and the wisdom of the silence.',
    cover: 'linear-gradient(145deg, #3d0c11 0%, #a8385d 55%, #f6d9e0 100%)',
    accent: '#a8385d',
    readerUrl: '/the-voice-of-the-silence.html',
  },
  {
    id: 'the-hidden-side-of-things',
    title: 'The Hidden Side of Things',
    author: 'C. W. Leadbeater',
    genre: 'Spirituality',
    year: 1913,
    pages: 808,
    rating: 4.7,
    description: 'Leadbeater’s wide-ranging study of the unseen side of everyday life — the occult effects of places, people, objects, ceremonies, and nature.',
    cover: 'linear-gradient(145deg, #1a1428 0%, #5c4a8a 55%, #d9d0ee 100%)',
    accent: '#5c4a8a',
    readerUrl: '/the-hidden-side-of-things.html',
  },
  {
    id: 'collected-fruits-of-occult-teaching',
    title: 'Collected Fruits of Occult Teaching',
    author: 'A. P. Sinnett',
    genre: 'Spirituality',
    year: 1919,
    pages: 343,
    rating: 4.7,
    description: 'Sinnett’s mature essays gathering the fruits of a lifetime in theosophy — the Masters, the planetary chain, the higher self, and the future of occult teaching.',
    cover: 'linear-gradient(145deg, #241a08 0%, #7a5c1e 55%, #ecd9a8 100%)',
    accent: '#7a5c1e',
    readerUrl: '/collected-fruits-of-occult-teaching.html',
  },
  {
    id: 'in-the-outer-court',
    title: 'In the Outer Court',
    author: 'Annie Besant',
    genre: 'Spirituality',
    year: 1895,
    pages: 95,
    rating: 4.8,
    description: 'Besant’s talks on the probationary path — purification, thought-control, the building of character, and service in the outer court of the Mysteries.',
    cover: 'linear-gradient(145deg, #08202b 0%, #2a7a8a 55%, #cfeef2 100%)',
    accent: '#2a7a8a',
    readerUrl: '/in-the-outer-court.html',
  },
  {
    id: 'letters-that-have-helped-me',
    title: 'Letters That Have Helped Me',
    author: 'William Q. Judge',
    genre: 'Spirituality',
    year: 1891,
    pages: 462,
    rating: 4.8,
    description: 'William Q. Judge’s warm letters of counsel to students — practical encouragement on the path, the inner life, and the everyday trials of the theosophist.',
    cover: 'linear-gradient(145deg, #1c0f24 0%, #6a3a8a 55%, #e2d3f2 100%)',
    accent: '#6a3a8a',
    readerUrl: '/letters-that-have-helped-me.html',
  },
  {
    id: 'the-light-of-the-soul',
    title: 'The Light of the Soul',
    author: 'Alice A. Bailey',
    genre: 'Spirituality',
    year: 1920,
    pages: 240,
    rating: 4.9,
    description: 'Alice A. Bailey’s paraphrase of the Yoga Sutras of Patanjali — the science of Raja Yoga, the control of the mind, and the illumination of the aspirant. Presented as teachings with reflective ponderings.',
    cover: 'linear-gradient(145deg, #fef3c7 0%, #f59e0b 52%, #fffbeb 100%)',
    accent: '#d97706',
    readerUrl: '/the-light-of-the-soul.html',
  },
  {
    id: 'a-treatise-on-cosmic-fire',
    title: 'A Treatise on Cosmic Fire',
    author: 'Alice A. Bailey',
    genre: 'Spirituality',
    year: 1925,
    pages: 1250,
    rating: 4.9,
    description: 'Alice A. Bailey’s monumental treatise on the fire aspect of the universe — fire by friction, solar fire, and electric fire. The threefold manifestation of cosmic energy across the solar system, planetary evolution, and human consciousness. Presented as teachings with reflective ponderings.',
    cover: 'linear-gradient(145deg, #fef3c7 0%, #f59e0b 52%, #fffbeb 100%)',
    accent: '#d97706',
    readerUrl: '/a-treatise-on-cosmic-fire.html',
  },
  {
    id: 'esoteric-healing',
    title: 'Esoteric Healing',
    author: 'Alice A. Bailey',
    genre: 'Spirituality',
    year: 1953,
    pages: 512,
    rating: 4.9,
    description: "Alice A. Bailey's comprehensive treatise on esoteric healing — the basic causes of disease, the requirements for true healing, and the fundamental laws governing the healing process. The three parts cover psychological, karmic, and etheric causes; the processes of restitution, elimination, and integration; and the seven modes of healing under cosmic law.",
    cover: 'linear-gradient(145deg, #fef3c7 0%, #f59e0b 52%, #fffbeb 100%)',
    accent: '#d97706',
    readerUrl: '/esoteric-healing.html',
  },
  {
    id: 'esoteric-psychology-volume-i',
    title: 'Esoteric Psychology Volume I',
    author: 'Alice A. Bailey',
    genre: 'Spirituality',
    year: 1936,
    pages: 137,
    rating: 5.0,
    description: 'Alice A. Bailey\'s foundational work on the seven rays — their expression through the creative builders, the kingdoms in nature, and the human family. Nine chapters covering the ray theory, ray-tablettes, ray correspondences, and the ray qualifications of nations and races.',
    cover: 'linear-gradient(145deg, #d4a574 0%, #e8b4a6 52%, #f5e1d0 100%)',
    accent: '#c47d4e',
    readerUrl: '/esoteric-psychology-volume-i.html',
  },
  {
    id: 'education-in-the-new-age',
    title: 'Education in the New Age',
    author: 'Alice A. Bailey',
    genre: 'Spirituality',
    year: 1954,
    pages: 320,
    rating: 4.9,
    description: "Alice A. Bailey's visionary work on education — the objective of new education, cultural unfoldment of the race, mental development of humanity, culture of the individual, and the science of the antahkarana. A blueprint for transforming education to serve the soul's evolution.",
    cover: 'linear-gradient(145deg, #fef3c7 0%, #f59e0b 52%, #fffbeb 100%)',
    accent: '#d97706',
    readerUrl: '/education-in-the-new-age.html',
  },
  {
    id: 'problems-of-humanity',
    title: 'Problems of Humanity',
    author: 'Alice A. Bailey',
    genre: 'Spirituality',
    year: 1947,
    pages: 190,
    rating: 4.8,
    description: "Alice A. Bailey's analysis of the major problems facing humanity in the aftermath of war: children, capital/labour, racial minorities, the role of churches, national rehabilitation, and international unity. A call for a new understanding of right human relations.",
    cover: 'linear-gradient(145deg, #fef3c7 0%, #f59e0b 52%, #fffbeb 100%)',
    accent: '#d97706',
    readerUrl: '/problems-of-humanity.html',
  },
]

const SAVED_KEY = 'spiritual-library-saved'
const PROGRESS_KEY = 'spiritual-library-progress'
const NOTES_KEY = 'sl_my_notes'

function readStoredNotes(): NoteItem[] {
  if (typeof window === 'undefined') return []

  try {
    const raw = window.localStorage.getItem(NOTES_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as NoteItem[]) : []
  } catch {
    return []
  }
}

function formatNoteDate(ts: number) {
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return ''
  }
}

function readStoredSaved(): string[] {
  if (typeof window === 'undefined') return []

  try {
    const raw = window.localStorage.getItem(SAVED_KEY)
    return raw ? (JSON.parse(raw) as string[]) : []
  } catch {
    return []
  }
}

function readStoredProgress(): Record<string, number> {
  if (typeof window === 'undefined') return {}

  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY)
    return raw ? (JSON.parse(raw) as Record<string, number>) : {}
  } catch {
    return {}
  }
}

function BookCover({
  book,
  size = 'md',
  progress,
}: {
  book: Book
  size?: 'sm' | 'md' | 'lg'
  progress?: number
}) {
  if (size === 'sm') {
    return (
      <div
        className="relative h-24 w-[68px] shrink-0 overflow-hidden border border-[#C9A227]/35 shadow-[0_8px_18px_rgba(0,0,0,0.45)]"
        style={{ background: book.cover }}
      >
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,11,12,0.22),rgba(11,11,12,0.72))]" />
        <div
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-[6px] bg-[linear-gradient(90deg,rgba(0,0,0,0.48),rgba(255,255,255,0.14)_65%,transparent)]"
        />
        <div className="absolute inset-1.5 border border-[#E8C87A]/25" />
        <div className="absolute inset-0 flex items-center justify-center px-2 text-center">
          <span className="line-clamp-3 font-display text-[11px] leading-[1.1] text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)]">
            {book.title}
          </span>
        </div>
      </div>
    )
  }

  const isLarge = size === 'lg'

  return (
    <div
      className="relative aspect-[3/4] w-full overflow-hidden"
      style={{ background: book.cover }}
    >
      {/* Contrast scrim for both dark and light gold gradients */}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(11,11,12,0.34),rgba(11,11,12,0.48)_48%,rgba(11,11,12,0.82))]" />
      {/* Physical book spine crease & sheen */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-[12px] bg-[linear-gradient(90deg,rgba(0,0,0,0.52)_0%,rgba(0,0,0,0.18)_45%,rgba(255,255,255,0.16)_68%,transparent_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(125deg,rgba(255,255,255,0.08)_0%,transparent_38%)]"
      />
      {/* Delicate gold double-frame border */}
      <div className="absolute inset-2.5 border border-[#E8C87A]/30" />
      <div className="absolute inset-[14px] border border-white/15" />

      <div
        className={`relative flex h-full flex-col items-center justify-between text-center text-white ${
          isLarge ? 'px-7 py-8' : 'px-5 py-6'
        }`}
      >
        <span className="font-label text-[8px] uppercase tracking-[0.26em] text-[#F5E3B3]/85 drop-shadow-[0_1px_3px_rgba(0,0,0,0.5)]">
          {book.genre}
        </span>

        <div className="flex flex-col items-center gap-2.5">
          <span
            className={`line-clamp-4 font-display leading-[1.12] tracking-[0.015em] text-white/95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)] ${
              isLarge ? 'text-3xl sm:text-[2rem]' : 'text-[1.15rem] sm:text-[1.35rem]'
            }`}
          >
            {book.title}
          </span>
          <div className="flex items-center gap-2 text-[#E8C87A]/75" aria-hidden="true">
            <span className="h-px w-6 bg-current" />
            <span className="text-[9px] leading-none">✦</span>
            <span className="h-px w-6 bg-current" />
          </div>
        </div>

        <div className="flex max-w-full flex-col items-center gap-0.5">
          <span
            className={`line-clamp-1 max-w-full font-read italic text-white/85 drop-shadow-[0_1px_4px_rgba(0,0,0,0.55)] ${
              isLarge ? 'text-sm' : 'text-xs'
            }`}
          >
            {book.author}
          </span>
          <span className="font-label text-[8px] tracking-[0.2em] text-[#E8C87A]/70">
            {book.year}
          </span>
        </div>
      </div>

      {typeof progress === 'number' && progress > 0 && (
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-black/45">
          <div className="h-full bg-[#F5E3B3]" style={{ width: `${progress}%` }} />
        </div>
      )}
    </div>
  )
}

function clampProgress(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)))
}

function Home() {
  const [books, setBooks] = useState<Book[]>(BOOKS)
  const [query, setQuery] = useState('')
  const [genre, setGenre] = useState('All genres')
  const [progressFilter, setProgressFilter] = useState<ProgressFilter>('all')
  const [sort, setSort] = useState<SortOption>('featured')
  const [progress, setProgress] = useState<Record<string, number>>(readStoredProgress)
  const [saved, setSaved] = useState<string[]>(readStoredSaved)
  const [remoteReady, setRemoteReady] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [readingBookId, setReadingBookId] = useState<string | null>(null)
  const [isFullWindow, setIsFullWindow] = useState(false)
  const [notes, setNotes] = useState<NoteItem[]>(readStoredNotes)
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const readerIframeRef = useRef<HTMLIFrameElement>(null)
  const lastPointerTypeRef = useRef<string>('mouse')
  const bookPreview = useBookPreview()

  const handlePrevPage = () => {
    try {
      const win = readerIframeRef.current?.contentWindow
      if (win) {
        win.postMessage({ type: 'NAV_PREV' }, '*')
        win.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
      }
      const doc = readerIframeRef.current?.contentDocument
      doc?.getElementById('prev-btn')?.click()
      doc?.getElementById('prevBtn')?.click()
      doc?.getElementById('prev')?.click()
      doc?.getElementById('float-prev')?.click()
    } catch { /* ignore */ }
  }

  const handleNextPage = () => {
    try {
      const win = readerIframeRef.current?.contentWindow
      if (win) {
        win.postMessage({ type: 'NAV_NEXT' }, '*')
        win.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
      }
      const doc = readerIframeRef.current?.contentDocument
      doc?.getElementById('next-btn')?.click()
      doc?.getElementById('nextBtn')?.click()
      doc?.getElementById('next')?.click()
      doc?.getElementById('float-next')?.click()
    } catch { /* ignore */ }
  }

  const handleOpenReaderSearch = () => {
    try {
      const win = readerIframeRef.current?.contentWindow
      if (win) {
        win.postMessage({ type: 'OPEN_SEARCH' }, '*')
      }
      const doc = readerIframeRef.current?.contentDocument
      doc?.getElementById('search-toggle')?.click()
      doc?.getElementById('searchBtn')?.click()
      doc?.getElementById('search-btn')?.click()
    } catch { /* ignore */ }
  }

  const toggleFullWindow = () => {
    setIsFullWindow((prev) => {
      const next = !prev
      try {
        const win = readerIframeRef.current?.contentWindow
        win?.postMessage({ type: 'SET_FULL_WINDOW', isFullWindow: next }, '*')
        const doc = readerIframeRef.current?.contentDocument
        if (doc) {
          doc.body.classList.toggle('full-window', next)
        }
      } catch { /* ignore */ }
      return next
    })
  }

  useEffect(() => {
    const handleMessage = (e: MessageEvent) => {
      if (e.data?.type === 'TOGGLE_FULL_WINDOW') {
        toggleFullWindow()
      }
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [])

  useEffect(() => {
    if (!readingBookId) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      if (e.key === 'ArrowLeft') handlePrevPage()
      if (e.key === 'ArrowRight') handleNextPage()
      if ((e.metaKey || e.ctrlKey) && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault()
        handleOpenReaderSearch()
      }
      if (e.key === 'Escape' && isFullWindow) {
        toggleFullWindow()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [readingBookId, isFullWindow])

  useEffect(() => {
    function refreshNotes() {
      setNotes(readStoredNotes())
    }

    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key === NOTES_KEY) refreshNotes()
    }

    window.addEventListener('storage', onStorage)
    window.addEventListener('focus', refreshNotes)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('focus', refreshNotes)
    }
  }, [])



  function deleteNote(noteId: string) {
    const next = notes.filter((note) => note.id !== noteId)
    setNotes(next)
    window.localStorage.setItem(NOTES_KEY, JSON.stringify(next))
  }

  function clearNotes() {
    setNotes([])
    window.localStorage.setItem(NOTES_KEY, JSON.stringify([]))
  }

  useEffect(() => {
    let active = true

    async function hydrateFromSupabase() {
      const [remoteBooks, remoteShelf] = await Promise.all([fetchRemoteBooks(), fetchRemoteShelf()])

      if (!active) return

      if (remoteBooks && remoteBooks.length > 0) {
        // Merge: local catalog is the base so newly added books always appear;
        // remote rows (edited in Supabase) override matching ids, and any
        // remote-only custom rows are appended.
        const remoteById = new Map(remoteBooks.map((book) => [book.id, book]))
        const merged = BOOKS.map((book) => remoteById.get(book.id) ?? book)
        const localIds = new Set(BOOKS.map((book) => book.id))
        const remoteOnly = remoteBooks.filter((book) => !localIds.has(book.id))
        setBooks([...merged, ...remoteOnly])
      }

      if (remoteShelf) {
        setSaved(remoteShelf.saved)
        setProgress(remoteShelf.progress)
      }

      setRemoteReady(true)
    }

    void hydrateFromSupabase()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!remoteReady) return

    window.localStorage.setItem(SAVED_KEY, JSON.stringify(saved))
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress))

    if (syncTimer.current) clearTimeout(syncTimer.current)
    syncTimer.current = setTimeout(() => {
      setSyncing(true)
      void syncRemoteShelf(saved, progress).finally(() => setSyncing(false))
    }, 800)

    return () => {
      if (syncTimer.current) clearTimeout(syncTimer.current)
    }
  }, [progress, remoteReady, saved])

  const genreOptions = useMemo(
    () => ['All genres', ...Array.from(new Set(books.map((book) => book.genre)))],
    [books],
  )

  const savedIds = useMemo(() => new Set(saved), [saved])

  const filteredBooks = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()

    const matches = books.filter((book) => {
      const value = progress[book.id] ?? 0
      const matchesQuery =
        normalizedQuery.length === 0 ||
        [book.title, book.author, book.genre, book.description]
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery)
      const matchesGenre = genre === 'All genres' || book.genre === genre
      const matchesProgress =
        progressFilter === 'all' ||
        (progressFilter === 'unread' && value === 0) ||
        (progressFilter === 'reading' && value > 0 && value < 100) ||
        (progressFilter === 'finished' && value >= 100)

      return matchesQuery && matchesGenre && matchesProgress
    })

    return [...matches].sort((a, b) => {
      if (sort === 'rating') return b.rating - a.rating
      if (sort === 'title') return a.title.localeCompare(b.title)
      if (sort === 'newest') return b.year - a.year
      if (sort === 'oldest') return a.year - b.year
      return books.findIndex((book) => book.id === a.id) - books.findIndex((book) => book.id === b.id)
    })
  }, [books, genre, progress, progressFilter, query, sort])

  const readingCount = books.filter((book) => {
    const value = progress[book.id] ?? 0
    return value > 0 && value < 100
  }).length
  const finishedCount = books.filter((book) => (progress[book.id] ?? 0) >= 100).length
  const averageProgress = books.length
    ? Math.round(books.reduce((sum, book) => sum + (progress[book.id] ?? 0), 0) / books.length)
    : 0
  const savedBooks = books.filter((book) => savedIds.has(book.id))
  const continueBooks = books.filter((book) => {
    const value = progress[book.id] ?? 0
    return value > 0 && value < 100
  })
  const readingBook = books.find((book) => book.id === readingBookId) ?? null

  function toggleSaved(bookId: string) {
    setSaved((current) =>
      current.includes(bookId) ? current.filter((id) => id !== bookId) : [...current, bookId],
    )
  }

  function setBookProgress(bookId: string, value: number) {
    setProgress((current) => ({
      ...current,
      [bookId]: clampProgress(value),
    }))
  }

  function advanceProgress(bookId: string) {
    const current = progress[bookId] ?? 0
    setBookProgress(bookId, current >= 100 ? 0 : current + 10)
  }

  function resetLibrary() {
    const prevProgress = progress
    const prevSaved = saved
    const prevQuery = query
    const prevGenre = genre
    const prevProgressFilter = progressFilter
    const prevSort = sort

    setProgress({})
    setSaved([])
    setQuery('')
    setGenre('All genres')
    setProgressFilter('all')
    setSort('featured')

    toast('Library progress and filters reset', {
      action: {
        label: 'Undo',
        onClick: () => {
          setProgress(prevProgress)
          setSaved(prevSaved)
          setQuery(prevQuery)
          setGenre(prevGenre)
          setProgressFilter(prevProgressFilter)
          setSort(prevSort)
        },
      },
    })
  }

  const dateLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const featured = continueBooks[0] ?? books[0]
  const featuredProgress = featured ? progress[featured.id] ?? 0 : 0
  const toolbarButton =
    'flex h-8 items-center gap-1.5 border border-[#C9A227]/25 bg-transparent px-2.5 font-label text-[10px] uppercase tracking-[0.14em] text-[#9A948A] transition hover:border-[#C9A227]/60 hover:text-[#E8C87A]'

  function scrollToId(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <main className="min-h-screen overflow-x-hidden pb-24 text-[#E9E4D8] lg:pb-0">
      <a
        href="#collection"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:border focus:border-[#C9A227] focus:bg-[#141416] focus:px-4 focus:py-2 focus:font-label focus:text-xs focus:uppercase focus:tracking-[0.16em] focus:text-[#F5E3B3]"
      >
        Skip to collection
      </a>
      {/* Icon rail — desktop */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[76px] flex-col items-center justify-between border-r border-[#C9A227]/25 bg-[#0B0B0C]/95 py-7 backdrop-blur lg:flex">
        <div className="flex flex-col items-center gap-8">
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#C9A227]/40 bg-[#141416] text-[#E8C87A]">
            <LibraryBig className="h-5 w-5" />
          </div>
          <nav className="flex flex-col items-center gap-1.5" aria-label="Library sections">
            <button
              type="button"
              onClick={() => scrollToId('collection')}
              title="The collection"
              aria-label="Jump to the collection"
              className="flex h-11 w-11 items-center justify-center border border-[#C9A227]/25 text-[#E8C87A] transition hover:border-[#C9A227]/60"
            >
              <BookOpen className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollToId('continue')}
              title="Continue reading"
              aria-label="Jump to continue reading"
              className="flex h-11 w-11 items-center justify-center border border-transparent text-[#9A948A] transition hover:border-[#C9A227]/40 hover:text-[#E8C87A]"
            >
              <BookMarked className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollToId('notes-panel')}
              title="My notes"
              aria-label="Jump to my notes"
              className="flex h-11 w-11 items-center justify-center border border-transparent text-[#9A948A] transition hover:border-[#C9A227]/40 hover:text-[#E8C87A]"
            >
              <NotebookPen className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollToId('saved-panel')}
              title="Saved books"
              aria-label="Jump to saved books"
              className="flex h-11 w-11 items-center justify-center border border-transparent text-[#9A948A] transition hover:border-[#C9A227]/40 hover:text-[#E8C87A]"
            >
              <Bookmark className="h-4 w-4" />
            </button>
          </nav>
        </div>
        <div className="flex flex-col items-center gap-4">
          <button
            type="button"
            onClick={resetLibrary}
            title="Reset reading state"
            aria-label="Reset reading state"
            className="flex h-9 w-9 items-center justify-center text-[#9A948A] transition hover:text-[#E8C87A]"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <span aria-hidden="true" className="font-display text-lg text-[#C9A227]/60">
            ✦
          </span>
        </div>
      </aside>

      <div className="lg:pl-[76px]">
        <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-10">
          {/* Greeting */}
          <header className="flex flex-col gap-6 pb-8 pt-8 sm:flex-row sm:items-end sm:justify-between lg:pt-12">
            <div>
              <p className="font-label text-[10px] uppercase tracking-[0.38em] text-[#C9A227]">
                The Spiritual Library
              </p>
              <h1 className="mt-3 font-display text-[2.9rem] leading-[0.92] text-[#F5E3B3] sm:text-6xl lg:text-7xl">
                {greeting}.
              </h1>
              <p className="mt-4 max-w-xl font-read text-lg leading-7 text-[#9A948A]">
                A quiet room for the ageless wisdom. Pick up where you left off, or open a new tome.
              </p>
            </div>
            <div className="flex items-center gap-4">
              {syncing && (
                <span className="flex items-center gap-2 font-label text-[9px] uppercase tracking-[0.22em] text-[#C9A227]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Syncing
                </span>
              )}
              <span className="hidden whitespace-nowrap font-label text-[9px] uppercase tracking-[0.22em] text-[#9A948A] sm:block">
                {dateLabel}
              </span>
              <button
                type="button"
                onClick={resetLibrary}
                className="flex items-center gap-2 border border-[#C9A227]/25 px-3 py-2 font-label text-[9px] uppercase tracking-[0.2em] text-[#9A948A] transition hover:border-[#C9A227]/60 hover:text-[#E8C87A] lg:hidden"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>
          </header>

          {/* Featured tome */}
          {featured && (
            <section className="relative overflow-hidden border border-[#C9A227]/25 bg-[#141416]">
              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_78%_18%,rgba(201,162,39,0.14),transparent_45%),linear-gradient(120deg,#141416_0%,#0B0B0C_100%)]" />
              <div className="relative grid gap-8 p-6 sm:p-10 md:grid-cols-[1.15fr_0.85fr] md:items-center md:gap-10">
                <div>
                  <div className="flex items-center gap-3 font-label text-[9px] uppercase tracking-[0.3em] text-[#C9A227]">
                    <span>{featured.genre}</span>
                    <span className="h-px w-8 bg-[#C9A227]/50" />
                    <span>Featured tome</span>
                  </div>
                  <h2 className="mt-5 font-display text-4xl leading-[1.03] text-[#F5E3B3] sm:text-5xl">
                    {featured.title}
                  </h2>
                  <p className="mt-2 font-read text-lg italic text-[#9A948A]">
                    {featured.author} · {featured.year}
                  </p>
                  <p className="mt-5 max-w-xl font-read text-base leading-7 text-[#CFC9BC] line-clamp-3">
                    {featured.description}
                  </p>
                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <Button
                      onClick={() => setReadingBookId(featured.id)}
                      className="h-10 rounded-none bg-[#C9A227] px-5 font-label text-[10px] uppercase tracking-[0.2em] text-[#0B0B0C] hover:bg-[#E8C87A]"
                    >
                      <BookOpen className="h-4 w-4" />
                      {featuredProgress > 0 ? 'Resume' : 'Read now'}
                    </Button>
                    <IconAction
                      label={
                        savedIds.has(featured.id)
                          ? `Remove ${featured.title} from saved books`
                          : `Save ${featured.title}`
                      }
                      onClick={() => toggleSaved(featured.id)}
                      active={savedIds.has(featured.id)}
                    >
                      {savedIds.has(featured.id) ? (
                        <BookMarked className="h-4 w-4 fill-current" />
                      ) : (
                        <Bookmark className="h-4 w-4" />
                      )}
                    </IconAction>
                    <span className="flex items-center gap-1.5 font-label text-[10px] tracking-[0.16em] text-[#C9A227]">
                      <Star className="h-3 w-3 fill-current" />
                      {featured.rating.toFixed(1)}
                    </span>
                    {featuredProgress > 0 && (
                      <span className="font-label text-[9px] uppercase tracking-[0.2em] text-[#9A948A]">
                        {featuredProgress}% read
                      </span>
                    )}
                  </div>
                </div>

                <div className="relative mx-auto w-full max-w-[300px]">
                  <div className="absolute -inset-4 bg-[radial-gradient(circle,rgba(201,162,39,0.18),transparent_68%)] blur-xl" />
                  <div className="relative overflow-hidden border border-[#C9A227]/45 shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
                    <BookCover book={featured} size="lg" />
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Numbers */}
          <section className="mt-8 grid grid-cols-3 divide-x divide-[#C9A227]/20 border-y border-[#C9A227]/20 py-5">
            {[
              { value: books.length, label: 'Tomes' },
              { value: readingCount, label: 'In progress' },
              { value: finishedCount, label: 'Finished' },
            ].map((stat) => (
              <div key={stat.label} className="px-3 first:pl-0 last:pr-0 sm:px-8">
                <p className="font-display text-4xl leading-none text-[#E8C87A] sm:text-5xl">
                  {String(stat.value).padStart(2, '0')}
                </p>
                <p className="mt-2 font-label text-[9px] uppercase tracking-[0.24em] text-[#9A948A]">
                  {stat.label}
                </p>
              </div>
            ))}
          </section>

          {/* Continue shelf */}
          <section id="continue" className="mt-10 scroll-mt-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="font-label text-[9px] uppercase tracking-[0.3em] text-[#C9A227]">
                  The reading desk
                </p>
                <h2 className="mt-2 font-display text-3xl leading-none text-[#F5E3B3] sm:text-4xl">
                  Continue
                </h2>
              </div>
              <span className="font-label text-[9px] uppercase tracking-[0.2em] text-[#9A948A]">
                {continueBooks.length} open
              </span>
            </div>

            <div className="sn-shelf mt-5 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
              {continueBooks.length === 0 ? (
                <div className="flex min-w-full flex-col items-start justify-between gap-4 border border-dashed border-[#C9A227]/25 p-6 sm:flex-row sm:items-center">
                  <div>
                    <p className="font-display text-xl text-[#E9E4D8]">Nothing open just yet.</p>
                    <p className="mt-1 font-read text-sm text-[#9A948A]">
                      Begin a tome and it will wait for you here, exactly where you stopped.
                    </p>
                  </div>
                  {featured && (
                    <Button
                      onClick={() => setReadingBookId(featured.id)}
                      className="h-9 shrink-0 rounded-none border border-[#C9A227]/40 bg-transparent px-4 font-label text-[9px] uppercase tracking-[0.2em] text-[#E8C87A] hover:bg-[#C9A227]/10"
                    >
                      Begin with {featured.title.split(' ').slice(0, 2).join(' ')}
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              ) : (
                continueBooks.map((book) => {
                  const value = progress[book.id] ?? 0
                  return (
                    <div
                      key={book.id}
                      className="min-w-[264px] max-w-[300px] flex-1 snap-start border border-[#C9A227]/20 bg-[#141416] p-4"
                    >
                      <div className="flex gap-4">
                        <BookCover book={book} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="font-label text-[8px] uppercase tracking-[0.22em] text-[#C9A227]">
                            {book.genre}
                          </p>
                          <h3 className="mt-1 line-clamp-2 font-display text-lg leading-tight text-[#E9E4D8]">
                            {book.title}
                          </h3>
                          <p className="mt-1 truncate font-read text-xs text-[#9A948A]">{book.author}</p>
                        </div>
                      </div>
                      <div className="mt-4 flex items-center justify-between font-label text-[9px] uppercase tracking-[0.18em] text-[#9A948A]">
                        <span>{value}% read</span>
                        <span>{book.pages} pp</span>
                      </div>
                      <div className="mt-2 h-px w-full bg-[#C9A227]/20">
                        <div className="h-px bg-[#E8C87A]" style={{ width: `${value}%` }} />
                      </div>
                      <button
                        type="button"
                        onClick={() => setReadingBookId(book.id)}
                        className="mt-4 flex w-full items-center justify-between border border-[#C9A227]/30 px-3 py-2 font-label text-[9px] uppercase tracking-[0.2em] text-[#E8C87A] transition hover:bg-[#C9A227]/10"
                      >
                        Continue
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )
                })
              )}
            </div>
          </section>

          {/* Collection */}
          <section id="collection" className="mt-12 scroll-mt-6 border-t border-[#C9A227]/20 pt-9">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="font-label text-[9px] uppercase tracking-[0.3em] text-[#C9A227]">
                  The collection
                </p>
                <h2 className="mt-2 font-display text-4xl leading-none text-[#F5E3B3] sm:text-5xl">
                  All tomes
                </h2>
                <p className="mt-2 font-read text-sm text-[#9A948A]">
                  Showing {filteredBooks.length} of {books.length} volumes
                </p>
              </div>
              <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
                <label className="relative flex-1 sm:w-[320px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C9A227]/70" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search title, author, theme…"
                    aria-label="Search the library"
                    className="h-10 w-full border border-[#C9A227]/25 bg-transparent pl-10 pr-3 font-read text-sm text-[#E9E4D8] placeholder:text-[#B0A99D]/80 focus:border-[#C9A227]/60 focus:outline-none"
                  />
                </label>
                <Select value={sort} onValueChange={(value) => setSort(value as SortOption)}>
                  <SelectTrigger className="h-10 w-full rounded-none border-[#C9A227]/25 bg-transparent font-label text-[10px] uppercase tracking-[0.18em] text-[#9A948A] focus:ring-[#C9A227]/40 sm:w-[190px]">
                    <ArrowUpDown className="h-3.5 w-3.5 text-[#C9A227]" />
                    <SelectValue placeholder="Sort" />
                  </SelectTrigger>
                  <SelectContent className="rounded-none border-[#C9A227]/30 bg-[#141416] text-[#E9E4D8]">
                    <SelectItem value="featured">Featured</SelectItem>
                    <SelectItem value="rating">Highest rated</SelectItem>
                    <SelectItem value="title">Title A–Z</SelectItem>
                    <SelectItem value="newest">Newest first</SelectItem>
                    <SelectItem value="oldest">Oldest first</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex w-fit flex-wrap gap-1 border border-[#C9A227]/20 p-1" role="group" aria-label="Reading state">
                {PROGRESS_FILTERS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={progressFilter === option.value}
                    onClick={() => setProgressFilter(option.value)}
                    className={`px-3 py-1.5 font-label text-[11px] uppercase tracking-[0.12em] transition ${
                      progressFilter === option.value
                        ? 'bg-[#C9A227] text-[#0B0B0C]'
                        : 'text-[#B0A99D] hover:text-[#E8C87A]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sn-shelf mt-4 flex gap-2 overflow-x-auto pb-2">
              {genreOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={genre === option}
                  onClick={() => setGenre(option)}
                  className={`shrink-0 border px-3 py-1.5 font-label text-[11px] uppercase tracking-[0.12em] transition ${
                    genre === option
                      ? 'border-[#C9A227] bg-[#C9A227]/15 text-[#F5E3B3]'
                      : 'border-[#C9A227]/20 text-[#B0A99D] hover:border-[#C9A227]/50 hover:text-[#E8C87A]'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>

            <div className="mt-8 grid gap-10 xl:grid-cols-[minmax(0,1fr)_300px]">
              <div>
                {filteredBooks.length === 0 ? (
                  <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 border border-dashed border-[#C9A227]/25 px-6 text-center">
                    <BookOpen className="h-9 w-9 text-[#C9A227]/60" />
                    <h3 className="font-display text-2xl text-[#F5E3B3]">No volumes matched</h3>
                    <p className="max-w-sm font-read text-sm leading-6 text-[#9A948A]">
                      Try clearing the search or choosing a different reading state.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-x-5 gap-y-9 md:grid-cols-3 xl:grid-cols-4">
                    {filteredBooks.map((book) => {
                      const value = progress[book.id] ?? 0
                      const isFinished = value >= 100
                      const isSaved = savedIds.has(book.id)

                      return (
                        <article key={book.id} className="group flex min-w-0 flex-col">
                          <button
                            type="button"
                            onPointerEnter={(event) => {
                              lastPointerTypeRef.current = event.pointerType
                              if (event.pointerType === 'mouse' && bookPreview.config.enabled) {
                                bookPreview.scheduleOpen(book, event.currentTarget)
                              }
                            }}
                            onPointerLeave={(event) => {
                              // Cancel pending open timer on quick sweeps.
                              // Once the centered Reading Desk is open, its backdrop sits
                              // over the card and causes a synthetic pointerleave — closing
                              // is handled by leaving the preview, clicking the backdrop,
                              // clicking Close, or pressing Esc.
                              if (event.pointerType === 'mouse' && bookPreview.config.enabled) {
                                bookPreview.cancelTimers()
                              }
                            }}
                            onPointerDown={(event) => {
                              lastPointerTypeRef.current = event.pointerType
                            }}
                            onKeyDown={(event) => {
                              if (
                                bookPreview.config.enabled &&
                                event.key === 'Enter' &&
                                bookPreview.activeBook?.id !== book.id
                              ) {
                                event.preventDefault()
                                bookPreview.openBook(book, event.currentTarget)
                              }
                            }}
                            onClick={(event) => {
                              if (
                                bookPreview.config.enabled &&
                                lastPointerTypeRef.current === 'touch' &&
                                bookPreview.activeBook?.id !== book.id
                              ) {
                                event.preventDefault()
                                bookPreview.openBook(book, event.currentTarget)
                                return
                              }
                              bookPreview.closePreview()
                              setReadingBookId(book.id)
                            }}
                            aria-label={`Open ${book.title} in reader`}
                            aria-expanded={bookPreview.config.enabled ? bookPreview.activeBook?.id === book.id : undefined}
                            className="relative block w-full overflow-hidden border border-[#C9A227]/25 text-left shadow-[0_10px_28px_rgba(0,0,0,0.4)] transition duration-300 hover:-translate-y-1 hover:border-[#C9A227]/70 hover:shadow-[0_18px_36px_rgba(0,0,0,0.6),0_0_24px_rgba(201,162,39,0.12)] focus-visible:border-[#C9A227] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A227]"
                          >
                            <BookCover book={book} size="md" progress={value} />
                          </button>

                          <div className="mt-3 flex items-center justify-between gap-2 font-label text-[9px] uppercase tracking-[0.16em] text-[#9A948A]">
                            <span>
                              {isFinished ? 'Finished' : value > 0 ? `Reading · ${value}%` : `${book.pages} pp`}
                            </span>
                            <span className="flex shrink-0 items-center gap-1 tracking-[0.1em] text-[#C9A227]">
                              <Star className="h-3 w-3 fill-current" />
                              {book.rating.toFixed(1)}
                            </span>
                          </div>
                          <div className="mt-1.5 h-px w-full bg-[#C9A227]/15">
                            <div
                              className="h-px bg-[#C9A227]"
                              style={{ width: `${value}%` }}
                            />
                          </div>

                          <div className="mt-auto flex items-center gap-1.5 pt-3">
                            <Button
                              onClick={() => setReadingBookId(book.id)}
                              aria-label={`Read ${book.title}`}
                              className="h-8 flex-1 rounded-none bg-[#C9A227] px-2 font-label text-[9px] uppercase tracking-[0.16em] text-[#0B0B0C] hover:bg-[#E8C87A]"
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Read</span>
                            </Button>
                            <IconAction
                              label={isFinished ? `Restart ${book.title}` : `Advance ${book.title} progress`}
                              onClick={() => advanceProgress(book.id)}
                            >
                              {isFinished ? (
                                <Undo2 className="h-3.5 w-3.5" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              )}
                            </IconAction>
                            <IconAction
                              label={`Download ${book.title} as PDF`}
                              href={(book.readerUrl ?? '').replace(/\.html$/, '.pdf')}
                            >
                              <Download className="h-3.5 w-3.5" />
                            </IconAction>
                            <IconAction
                              label={
                                isSaved
                                  ? `Remove ${book.title} from saved books`
                                  : `Save ${book.title}`
                              }
                              onClick={() => toggleSaved(book.id)}
                              active={isSaved}
                            >
                              {isSaved ? (
                                <BookMarked className="h-3.5 w-3.5 fill-current" />
                              ) : (
                                <Bookmark className="h-3.5 w-3.5" />
                              )}
                            </IconAction>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Right rail */}
              <aside className="space-y-5 xl:sticky xl:top-8 xl:self-start">
                <div className="border border-[#C9A227]/20 bg-[#141416] p-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-2xl leading-none text-[#F5E3B3]">Today</h3>
                    <span className="font-label text-[8px] uppercase tracking-[0.2em] text-[#9A948A]">
                      {dateLabel}
                    </span>
                  </div>
                  <p className="mt-2 font-read text-sm leading-6 text-[#9A948A]">
                    {readingCount === 0
                      ? 'The desk is clear. A good evening to begin.'
                      : `${readingCount} ${readingCount === 1 ? 'tome' : 'tomes'} open · ${averageProgress}% of the library read`}
                  </p>
                  <div className="mt-4 space-y-3">
                    {continueBooks.slice(0, 4).map((book) => {
                      const value = progress[book.id] ?? 0
                      return (
                        <button
                          key={book.id}
                          type="button"
                          onClick={() => setReadingBookId(book.id)}
                          className="flex w-full items-center gap-3 text-left"
                        >
                          <span
                            className="h-11 w-8 shrink-0 border border-[#C9A227]/20"
                            style={{ background: book.cover }}
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-read text-sm text-[#E9E4D8]">
                              {book.title}
                            </span>
                            <span className="mt-1.5 block h-px w-full bg-[#C9A227]/20">
                              <span
                                className="block h-px bg-[#E8C87A]"
                                style={{ width: `${value}%` }}
                              />
                            </span>
                          </span>
                          <span className="font-label text-[9px] text-[#C9A227]">{value}%</span>
                        </button>
                      )
                    })}
                    {continueBooks.length === 0 && (
                      <p className="border-t border-[#C9A227]/15 pt-3 font-read text-sm italic text-[#9A948A]">
                        Nothing open. The shelf is patient.
                      </p>
                    )}
                  </div>
                </div>

                <div className="border border-[#C9A227]/20 bg-[#141416] p-5">
                  <h3 className="font-display text-2xl leading-none text-[#F5E3B3]">
                    {new Date().toLocaleDateString(undefined, { month: 'long' })}
                  </h3>
                  <dl className="mt-4 space-y-3">
                    {[
                      { label: 'Volumes finished', value: finishedCount },
                      { label: 'Average progress', value: `${averageProgress}%` },
                      { label: 'Saved for later', value: savedBooks.length },
                      { label: 'Notes kept', value: notes.length },
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="flex items-baseline justify-between gap-3 border-b border-[#C9A227]/10 pb-2 last:border-0 last:pb-0"
                      >
                        <dt className="font-label text-[9px] uppercase tracking-[0.16em] text-[#9A948A]">
                          {row.label}
                        </dt>
                        <dd className="font-display text-xl text-[#E8C87A]">{row.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div id="saved-panel" className="scroll-mt-6 border border-[#C9A227]/20 bg-[#141416] p-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-display text-2xl leading-none text-[#F5E3B3]">Saved</h3>
                    <span className="font-label text-[9px] text-[#C9A227]">{savedBooks.length}</span>
                  </div>
                  {savedBooks.length === 0 ? (
                    <p className="mt-3 font-read text-sm leading-6 text-[#9A948A]">
                      Tap the bookmark on any tome to keep it here.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {savedBooks.map((book) => (
                        <div key={book.id} className="flex items-center gap-3">
                          <span
                            className="h-11 w-8 shrink-0 border border-[#C9A227]/20"
                            style={{ background: book.cover }}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-read text-sm text-[#E9E4D8]">{book.title}</p>
                            <p className="truncate font-label text-[8px] uppercase tracking-[0.14em] text-[#9A948A]">
                              {book.author}
                            </p>
                          </div>
                          <IconAction
                            label={`Remove ${book.title} from saved books`}
                            onClick={() => toggleSaved(book.id)}
                          >
                            <X className="h-3.5 w-3.5" />
                          </IconAction>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div id="notes-panel" className="scroll-mt-6 border border-[#C9A227]/20 bg-[#141416] p-5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="flex items-center gap-2 font-display text-2xl leading-none text-[#F5E3B3]">
                      Notes
                    </h3>
                    {notes.length > 0 && (
                      <button
                        type="button"
                        onClick={clearNotes}
                        className="flex items-center gap-1 font-label text-[8px] uppercase tracking-[0.16em] text-[#9A948A] transition hover:text-[#E8C87A]"
                      >
                        <Trash2 className="h-3 w-3" />
                        Clear
                      </button>
                    )}
                  </div>
                  <p className="mt-2 font-read text-sm leading-6 text-[#9A948A]">
                    Passages you save while reading. Select any text inside a book and tap “Add to my
                    note”.
                  </p>
                  {notes.length === 0 ? (
                    <p className="mt-4 border border-dashed border-[#C9A227]/20 p-4 font-read text-sm leading-6 text-[#9A948A]">
                      No notes yet. Open a tome, highlight a passage, and it will appear here.
                    </p>
                  ) : (
                    <div className="mt-4 max-h-[360px] space-y-3 overflow-y-auto pr-1">
                      {notes.map((note) => (
                        <div key={note.id} className="border-l border-[#C9A227]/50 pl-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate font-label text-[9px] uppercase tracking-[0.14em] text-[#C9A227]">
                                {note.book}
                              </p>
                              <p className="truncate font-label text-[8px] tracking-[0.1em] text-[#9A948A]">
                                {note.page ? `${note.page} · ` : ''}
                                {formatNoteDate(note.ts)}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => deleteNote(note.id)}
                              aria-label={`Delete note from ${note.book}`}
                              className="shrink-0 text-[#9A948A] transition hover:text-[#E8C87A]"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                          <p className="mt-2 line-clamp-4 font-read text-sm italic leading-6 text-[#CFC9BC]">
                            “{note.text}”
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-[#C9A227]/30 bg-[#C9A227]/[0.06] p-5">
                  <Sparkles className="h-4 w-4 text-[#C9A227]" />
                  <h3 className="mt-3 font-display text-xl leading-tight text-[#F5E3B3]">
                    Read with a pencil in hand.
                  </h3>
                  <p className="mt-2 font-read text-sm leading-6 text-[#9A948A]">
                    Highlight a passage inside any book to ask the assistant about it or keep it in
                    your notes. Everything stays in this browser.
                  </p>
                </div>
              </aside>
            </div>
          </section>
        </div>
      </div>

      {/* Bottom nav — mobile */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-[#C9A227]/25 bg-[#0B0B0C]/95 backdrop-blur lg:hidden"
        aria-label="Library sections"
      >
        {[
          { label: 'Library', target: 'collection', icon: BookOpen },
          { label: 'Reading', target: 'continue', icon: BookMarked },
          { label: 'Saved', target: 'saved-panel', icon: Bookmark },
          { label: 'Notes', target: 'notes-panel', icon: NotebookPen },
        ].map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.label}
              type="button"
              onClick={() => scrollToId(item.target)}
              className="flex min-h-[52px] flex-col items-center justify-center gap-1 py-2.5 font-label text-[11px] uppercase tracking-[0.1em] text-[#B0A99D] transition hover:text-[#E8C87A]"
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          )
        })}
      </nav>

      <BookPreview
        book={bookPreview.activeBook}
        anchorRect={bookPreview.anchorRect}
        triggerElement={bookPreview.triggerElement}
        isHoveringPreview={bookPreview.isHoveringPreview}
        config={bookPreview.config}
        onClose={bookPreview.closePreview}
        onReadFullBook={(book) => setReadingBookId(book.id)}
        onPointerEnter={bookPreview.handlePreviewPointerEnter}
        onPointerLeave={bookPreview.handlePreviewPointerLeave}
      />

      <Dialog
        open={readingBookId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setReadingBookId(null)
            setIsFullWindow(false)
            setNotes(readStoredNotes())
          }
        }}
      >
        <BookPreview
        book={bookPreview.activeBook}
        anchorRect={bookPreview.anchorRect}
        triggerElement={bookPreview.triggerElement}
        isHoveringPreview={bookPreview.isHoveringPreview}
        config={bookPreview.config}
        onClose={bookPreview.closePreview}
        onReadFullBook={(book) => setReadingBookId(book.id)}
        onPointerEnter={bookPreview.handlePreviewPointerEnter}
        onPointerLeave={bookPreview.handlePreviewPointerLeave}
      />

      <DialogContent
          fullWindow={isFullWindow}
          showCloseButton={false}
          onEscapeKeyDown={(e) => {
            if (isFullWindow) {
              e.preventDefault()
              toggleFullWindow()
            }
          }}
          className={
            isFullWindow
              ? '!fixed !inset-0 !top-0 !left-0 !right-0 !bottom-0 !translate-x-0 !translate-y-0 !transform-none !h-screen !w-screen !max-w-none !rounded-none !border-0 bg-[#0B0B0C] p-0 gap-0 flex flex-col z-[100]'
              : 'h-[92vh] max-w-6xl gap-0 overflow-hidden rounded-none border-[#C9A227]/30 bg-[#0B0B0C] p-0 sm:max-w-6xl flex flex-col'
          }
        >
          {/* Reader toolbar */}
          <div className="z-50 flex h-12 shrink-0 items-center justify-between border-b border-[#C9A227]/25 bg-[#141416]/95 px-3 backdrop-blur sm:px-4">
            <div className="flex min-w-0 items-center gap-3 pr-2">
              <span className="truncate font-display text-base text-[#F5E3B3]">
                {readingBook?.title}
              </span>
              <span className="hidden truncate font-read text-xs italic text-[#9A948A] sm:inline">
                {readingBook?.author}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <div className="flex items-center border border-[#C9A227]/25">
                <button
                  onClick={handlePrevPage}
                  className="flex h-8 items-center gap-1 px-2 font-label text-[10px] uppercase tracking-[0.12em] text-[#9A948A] transition hover:text-[#E8C87A]"
                  title="Previous Page / Chapter (←)"
                  type="button"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Prev</span>
                </button>
                <div className="h-3.5 w-px bg-[#C9A227]/25" />
                <button
                  onClick={handleNextPage}
                  className="flex h-8 items-center gap-1 px-2 font-label text-[10px] uppercase tracking-[0.12em] text-[#9A948A] transition hover:text-[#E8C87A]"
                  title="Next Page / Chapter (→)"
                  type="button"
                >
                  <span className="hidden sm:inline">Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                onClick={handleOpenReaderSearch}
                className={toolbarButton}
                title="Search inside book (⌘F)"
                type="button"
              >
                <Search className="h-3.5 w-3.5 text-[#C9A227]" />
                <span className="hidden sm:inline">Search</span>
              </button>

              <button
                onClick={toggleFullWindow}
                className={toolbarButton}
                title={isFullWindow ? 'Exit full window (Esc)' : 'Read in full window'}
                type="button"
              >
                {isFullWindow ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">{isFullWindow ? 'Exit Full' : 'Full Window'}</span>
              </button>

              <a
                href={readingBook?.readerUrl ?? '/the-serpent-power.html'}
                target="_blank"
                rel="noreferrer"
                className="flex h-8 w-8 items-center justify-center border border-[#C9A227]/25 text-[#9A948A] transition hover:border-[#C9A227]/60 hover:text-[#E8C87A]"
                title="Open reader in standalone tab"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <button
                onClick={() => {
                  setReadingBookId(null)
                  setIsFullWindow(false)
                }}
                className="flex h-8 w-8 items-center justify-center border border-[#C9A227]/25 text-[#9A948A] transition hover:border-[#C9A227]/60 hover:text-[#E8C87A]"
                title="Close reader (Esc)"
                type="button"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <BookPreview
        book={bookPreview.activeBook}
        anchorRect={bookPreview.anchorRect}
        triggerElement={bookPreview.triggerElement}
        isHoveringPreview={bookPreview.isHoveringPreview}
        config={bookPreview.config}
        onClose={bookPreview.closePreview}
        onReadFullBook={(book) => setReadingBookId(book.id)}
        onPointerEnter={bookPreview.handlePreviewPointerEnter}
        onPointerLeave={bookPreview.handlePreviewPointerLeave}
      />

      <DialogHeader className="sr-only">
            <BookPreview
        book={bookPreview.activeBook}
        anchorRect={bookPreview.anchorRect}
        triggerElement={bookPreview.triggerElement}
        isHoveringPreview={bookPreview.isHoveringPreview}
        config={bookPreview.config}
        onClose={bookPreview.closePreview}
        onReadFullBook={(book) => setReadingBookId(book.id)}
        onPointerEnter={bookPreview.handlePreviewPointerEnter}
        onPointerLeave={bookPreview.handlePreviewPointerLeave}
      />

      <DialogTitle>{readingBook ? `Read ${readingBook.title}` : 'Read book'}</DialogTitle>
          </DialogHeader>

          <div className="relative w-full flex-1 overflow-hidden bg-[#0B0B0C]">
            <button
              onClick={handlePrevPage}
              className="absolute left-4 top-1/2 z-40 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#C9A227]/30 bg-[#141416]/90 text-[#E8C87A] shadow-xl backdrop-blur transition hover:border-[#C9A227]/70 md:flex"
              title="Previous Page (←)"
              type="button"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <button
              onClick={handleNextPage}
              className="absolute right-4 top-1/2 z-40 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-[#C9A227]/30 bg-[#141416]/90 text-[#E8C87A] shadow-xl backdrop-blur transition hover:border-[#C9A227]/70 md:flex"
              title="Next Page (→)"
              type="button"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

            <iframe
              ref={readerIframeRef}
              src={readingBook?.readerUrl ?? '/the-serpent-power.html'}
              title={readingBook ? `${readingBook.title} reader` : 'Book reader'}
              className="block h-full w-full border-0"
              allow="fullscreen"
              onLoad={() => {
                try {
                  const win = readerIframeRef.current?.contentWindow
                  win?.postMessage({ type: 'SET_FULL_WINDOW', isFullWindow }, '*')
                  const doc = readerIframeRef.current?.contentDocument
                  if (doc) {
                    doc.body.classList.toggle('full-window', isFullWindow)
                  }
                } catch { /* ignore */ }
              }}
            />
          </div>
        </DialogContent>
      </Dialog>
    </main>
  )
}

export default Home
