import { useState, useRef, useEffect } from 'react'
import { Tags, Plus, Pencil, Trash2, Check, RotateCcw, GripVertical } from 'lucide-react'
import { useExpenseStore } from '../../store/useExpenseStore'
import { createPortal } from 'react-dom'
import type { TransactionType } from '../../utils/finance'
import {
  CATEGORY_ICON_CATALOG,
  getCategoryIcon,
  getCategoryType,
  getIconByKey,
  getIconLabel,
} from '../../utils/categoryIcons'
import { ManagerShell } from '../ManagerShell/ManagerShell'
import { DeleteWithRedirectModal } from '../DeleteWithRedirectModal/DeleteWithRedirectModal'

interface CategoryManagerProps {
  isOpen: boolean
  onClose: () => void
}

type Mode = 'list' | 'add' | 'edit'

type PickerTarget = { kind: 'new' } | { kind: 'cat'; cat: string }

export function CategoryManager({ isOpen, onClose }: CategoryManagerProps) {
  const {
    categories, addCategory, removeCategory, renameCategory, reorderCategories,
    categoryIcons, setCategoryIcon, categoryTypes, setCategoryType, addToast, expenses,
  } = useExpenseStore()

  const [activeTab, setActiveTab] = useState<TransactionType>('expense')
  const [formType, setFormType] = useState<TransactionType>('expense')

  const expenseCategories = categories.filter((c) => getCategoryType(c, categoryTypes) === 'expense')
  const incomeCategories = categories.filter((c) => getCategoryType(c, categoryTypes) === 'income')
  const visibleCategories = activeTab === 'income' ? incomeCategories : expenseCategories

  // ── Drag-to-reorder das categorias ──────────────────────────────────────────
  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)

  const handleDrop = (targetIndex: number) => {
    if (dragIndex !== null && dragIndex !== targetIndex) {
      const fromName = visibleCategories[dragIndex]
      const toName = visibleCategories[targetIndex]
      const realFrom = categories.indexOf(fromName)
      const realTo = categories.indexOf(toName)
      if (realFrom !== -1 && realTo !== -1) {
        reorderCategories(realFrom, realTo)
      }
    }
    setDragIndex(null)
    setOverIndex(null)
  }

  const [mode, setMode] = useState<Mode>('list')
  const [editingCat, setEditingCat] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)

  // Nova categoria
  const [newName, setNewName] = useState('')
  const [newIcon, setNewIcon] = useState('alimentacao')

  // Edição
  const [editName, setEditName] = useState('')
  const [renaming, setRenaming] = useState(false)

  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (isOpen) {
      setMode('list')
      setEditingCat(null)
      setDeleteTarget(null)
      setNewName('')
      setNewIcon(activeTab === 'income' ? 'carteira' : 'alimentacao')
      setFormType(activeTab)
      setRenaming(false)
    }
  }, [isOpen])

  useEffect(() => {
    if (mode === 'add' || mode === 'edit') {
      setTimeout(() => nameRef.current?.focus(), 50)
    }
  }, [mode])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed) return

    if (mode === 'add') {
      if (categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
        addToast('Essa categoria já existe.', 'error')
        return
      }
      addCategory(trimmed, formType)
      setCategoryIcon(trimmed, newIcon)
      setActiveTab(formType)
      setNewName('')
      setNewIcon(formType === 'income' ? 'carteira' : 'alimentacao')
    } else if (editingCat) {
      let targetName = editingCat
      if (trimmed !== editingCat) {
        if (categories.some((c) => c.toLowerCase() === trimmed.toLowerCase() && c !== editingCat)) {
          addToast('Já existe uma categoria com esse nome.', 'error')
          return
        }
        renameCategory(editingCat, trimmed)
        targetName = trimmed
      }
      setCategoryType(targetName, formType)
      setActiveTab(formType)
      if (trimmed === editingCat) {
        addToast(`"${targetName}" atualizada.`, 'success')
      }
      setEditingCat(null)
      setRenaming(false)
    }
    setMode('list')
  }

  const startEdit = (cat: string) => {
    setEditingCat(cat)
    setEditName(cat)
    setRenaming(false)
    setNewName(cat)
    setFormType(getCategoryType(cat, categoryTypes))
    setMode('edit')
  }

  const startRename = (cat: string) => {
    setRenaming(true)
    setEditName(cat)
  }

  const cancelEdit = () => {
    setEditingCat(null)
    setRenaming(false)
    setMode('list')
  }

  const confirmDelete = (redirectToId?: string) => {
    if (!deleteTarget) return
    removeCategory(deleteTarget, redirectToId)
    setDeleteTarget(null)
  }

  const linkedCount = deleteTarget
    ? expenses.filter((e) => e.category === deleteTarget).length
    : 0

  // ── Picker de ícone em portal ──────────────────────────────────────────────
  const [picker, setPicker] = useState<PickerTarget | null>(null)
  const [pickerPos, setPickerPos] = useState<{ top: number; left: number } | null>(null)
  const pickerAnchor = useRef<HTMLElement | null>(null)
  const pickerRef = useRef<HTMLDivElement>(null)

  const placePicker = () => {
    const r = pickerAnchor.current?.getBoundingClientRect()
    if (!r) return
    setPickerPos({
      top: Math.max(8, Math.min(r.bottom + 6, window.innerHeight - 288)),
      left: Math.max(8, Math.min(r.left, window.innerWidth - 256)),
    })
  }

  useEffect(() => {
    if (!picker) { setPickerPos(null); return }
    placePicker()
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (pickerRef.current?.contains(t) || pickerAnchor.current?.contains(t)) return
      setPicker(null)
    }
    const onScroll = () => placePicker()
    document.addEventListener('mousedown', onDown)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [picker])

  const openPicker = (target: PickerTarget, el: HTMLElement) => {
    pickerAnchor.current = el
    setPicker(target)
  }

  const chooseIcon = (key: string) => {
    if (!picker) return
    if (picker.kind === 'new') {
      setNewIcon(key)
    } else {
      setCategoryIcon(picker.cat, key)
      addToast(`Ícone de "${picker.cat}" atualizado.`, 'success')
    }
    setPicker(null)
  }

  const pickerActive =
    picker?.kind === 'new' ? newIcon : picker ? categoryIcons[picker.cat] ?? '' : ''

  const iconPicker = picker && pickerPos
    ? createPortal(
        <div
          ref={pickerRef}
          style={{ top: pickerPos.top, left: pickerPos.left }}
          className="fixed z-[60] w-60 max-h-64 overflow-y-auto scrollbar-thin bg-surface rounded-xl shadow-xl border border-border p-2 grid grid-cols-5 gap-1"
        >
          {CATEGORY_ICON_CATALOG.map(({ key, label, icon: Icon }) => {
            const active = key === pickerActive
            return (
              <button
                key={key}
                type="button"
                title={label}
                aria-label={label}
                onClick={() => chooseIcon(key)}
                className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all duration-150 ${
                  active
                    ? 'bg-accent text-white scale-110'
                    : 'bg-surface-muted text-text-secondary hover:bg-surface-hover hover:scale-105'
                }`}
              >
                <Icon size={18} strokeWidth={active ? 2.5 : 2} />
              </button>
            )
          })}
        </div>,
        document.body,
      )
    : null

  // ── Formulário (add / edit) ─────────────────────────────────────────────────
  if (mode === 'add' || mode === 'edit') {
    const currentIcon = mode === 'add' ? newIcon : (editingCat ? categoryIcons[editingCat] ?? '' : '')
    const currentIconLabel = getIconLabel(currentIcon || undefined)
    const IconComp = getIconByKey(currentIcon)

    return (
      <>
        <ManagerShell
          isOpen={isOpen}
          onClose={onClose}
          title={mode === 'add' ? 'Nova categoria' : 'Editar categoria'}
          subtitle="Escolha um ícone e um nome"
          accent="#e07a5f"
          icon={<Tags size={20} />}
        >
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Ícone clicável */}
            <div className="flex justify-center">
              <button
                type="button"
                onClick={(e) => openPicker({ kind: mode === 'add' ? 'new' : 'cat', cat: editingCat ?? '' }, e.currentTarget)}
                className="w-16 h-16 rounded-2xl bg-surface-muted border-2 border-dashed border-border flex items-center justify-center hover:border-accent transition-colors group"
                title={`Ícone: ${currentIconLabel} — clique para trocar`}
                aria-label={`Ícone: ${currentIconLabel} — clique para trocar`}
              >
                <IconComp size={28} className="text-text-tertiary group-hover:text-accent transition-colors" />
              </button>
            </div>
  
            <div>
              <span className="block text-xs font-medium text-text-secondary mb-1.5 uppercase tracking-wider">
                Tipo da categoria
              </span>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'expense' as const, label: 'Despesa' },
                  { id: 'income' as const, label: 'Receita' },
                ]).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFormType(opt.id)}
                    aria-pressed={formType === opt.id}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-all ${
                      formType === opt.id
                        ? 'border-accent bg-accent/10 text-accent shadow-sm'
                        : 'border-border bg-surface-muted text-text-secondary hover:border-text-tertiary/40'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="cat-name" className="block text-xs font-medium text-text-secondary mb-1.5 uppercase tracking-wider">
                Nome
              </label>
              <input
                ref={nameRef}
                id="cat-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && cancelEdit()}
                placeholder={formType === 'income' ? 'Ex: Salário, Freelance...' : 'Ex: Alimentação, Transporte...'}
                className="w-full px-4 py-2.5 rounded-xl bg-surface-muted border border-border text-text-primary text-sm focus:outline-none focus:ring-2 focus:ring-accent/20 focus:border-accent transition-all placeholder:text-text-tertiary"
                required
              />
            </div>
  
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={cancelEdit}
                className="flex-1 py-2.5 px-4 rounded-xl border border-border text-text-secondary hover:bg-surface-muted transition-all text-sm font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 px-4 rounded-xl bg-accent text-white font-semibold hover:bg-accent-hover active:scale-[0.98] transition-all shadow-lg shadow-accent/25 text-sm"
              >
                {mode === 'add' ? 'Criar categoria' : 'Salvar'}
              </button>
            </div>
          </form>
        </ManagerShell>
        {iconPicker}
      </>
    )
  }

  // ── Lista ───────────────────────────────────────────────────────────────────
  return (
    <>
      <ManagerShell
        isOpen={isOpen}
        onClose={onClose}
        title="Gerenciar categorias"
        subtitle={`${expenseCategories.length} de despesa · ${incomeCategories.length} de receita`}
        accent="#e07a5f"
        icon={<Tags size={20} />}
        footer={
          <button
            onClick={() => {
              setFormType(activeTab)
              setNewIcon(activeTab === 'income' ? 'carteira' : 'alimentacao')
              setMode('add')
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-accent text-white font-semibold hover:bg-accent-hover active:scale-[0.98] transition-all shadow-lg shadow-accent/25 text-sm flex items-center justify-center gap-2"
          >
            <Plus size={16} />
            Adicionar categoria de {activeTab === 'income' ? 'receita' : 'despesa'}
          </button>
        }
      >
        <div className="mb-4 flex gap-1 rounded-xl bg-surface-muted p-1">
          {([
            { id: 'expense' as const, label: 'Despesas', count: expenseCategories.length },
            { id: 'income' as const, label: 'Receitas', count: incomeCategories.length },
          ]).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id)
                setEditingCat(null)
                setRenaming(false)
              }}
              aria-pressed={activeTab === tab.id}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-all ${
                activeTab === tab.id
                  ? 'bg-surface text-accent shadow-sm'
                  : 'text-text-tertiary hover:text-text-secondary'
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        {visibleCategories.length === 0 ? (
          <div className="py-12 text-center">
            <div className="w-16 h-16 rounded-2xl bg-surface-muted mx-auto mb-3 flex items-center justify-center">
              <Tags size={28} className="text-text-tertiary" />
            </div>
            <p className="text-sm text-text-secondary font-medium">
              Nenhuma categoria de {activeTab === 'income' ? 'receita' : 'despesa'} cadastrada
            </p>
            <p className="text-xs text-text-tertiary mt-1">Adicione a primeira abaixo</p>
          </div>
        ) : (
          <div className="space-y-2">
            {visibleCategories.map((cat, index) => {
              const isEditing = editingCat === cat
              const iconKey = categoryIcons[cat] ?? ''
              const IconComp = getCategoryIcon(cat, categoryIcons)
              const isDragging = dragIndex === index
              const isOver = overIndex === index && dragIndex !== null && dragIndex !== index

              return (
                <div
                  key={cat}
                  draggable={!isEditing}
                  onDragStart={() => setDragIndex(index)}
                  onDragEnd={() => { setDragIndex(null); setOverIndex(null) }}
                  onDragOver={(e) => {
                    e.preventDefault()
                    if (overIndex !== index) setOverIndex(index)
                  }}
                  onDragLeave={() => setOverIndex((cur) => (cur === index ? null : cur))}
                  onDrop={(e) => { e.preventDefault(); handleDrop(index) }}
                  className={`group flex items-center gap-3.5 p-3 rounded-xl border transition-all duration-200 ${
                    isDragging
                      ? 'opacity-40 scale-[0.98] border-accent/40 bg-accent/5'
                      : isOver
                        ? 'border-accent bg-accent/5 ring-2 ring-accent/30'
                        : 'border-border hover:bg-surface-muted'
                  }`}
                >
                  {/* Alça de arrastar */}
                  <span
                    className="flex-shrink-0 cursor-grab active:cursor-grabbing text-text-tertiary opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200"
                    title="Arrastar para reordenar"
                    aria-hidden="true"
                  >
                    <GripVertical size={14} />
                  </span>

                  {/* Ícone clicável */}
                  <button
                    type="button"
                    onClick={(e) => openPicker({ kind: 'cat', cat }, e.currentTarget)}
                    aria-label={`Trocar ícone de ${cat}`}
                    title={`Ícone: ${getIconLabel(iconKey || undefined)} — clique para trocar`}
                    className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors flex-shrink-0 ${
                      picker?.kind === 'cat' && picker.cat === cat
                        ? 'bg-accent text-white'
                        : 'bg-surface-muted text-text-secondary hover:bg-surface-hover'
                    }`}
                  >
                    <IconComp size={18} strokeWidth={picker?.kind === 'cat' && picker.cat === cat ? 2.5 : 2} />
                  </button>

                  <div className="flex-1 min-w-0">
                    {isEditing && renaming ? (
                      <input
                        autoFocus
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const trimmed = editName.trim()
                            if (!trimmed) return
                            if (trimmed !== cat) renameCategory(cat, trimmed)
                            setRenaming(false)
                          }
                          if (e.key === 'Escape') { setRenaming(false); setEditName(cat) }
                        }}
                        className="w-full px-2 py-1 rounded-lg bg-surface-muted text-text-primary text-sm border border-accent/40 focus:outline-none focus:ring-1 focus:ring-accent/50"
                      />
                    ) : (
                      <p className="text-sm font-semibold text-text-primary truncate">{cat}</p>
                    )}
                    {isEditing && !renaming && (
                      <p className="text-xs text-text-tertiary">
                        Clique no ícone para trocar — use o campo abaixo para renomear
                      </p>
                    )}
                  </div>

                  <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200">
                    {isEditing ? (
                      <>
                        <button
                          onClick={() => startRename(cat)}
                          title="Renomear"
                          aria-label={`Renomear ${cat}`}
                          className="p-2 rounded-lg text-text-tertiary hover:text-accent hover:bg-accent/10 transition-all"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => {
                            const trimmed = editName.trim()
                            if (!trimmed) return
                            if (trimmed !== cat) renameCategory(cat, trimmed)
                            setEditingCat(null)
                            setRenaming(false)
                            addToast(`"${trimmed}" atualizada.`, 'success')
                          }}
                          title="Salvar"
                          aria-label="Salvar"
                          className="p-2 rounded-lg text-green-600 hover:bg-green-50 transition-colors"
                        >
                          <Check size={14} />
                        </button>
                        <button
                          onClick={cancelEdit}
                          title="Cancelar"
                          aria-label="Cancelar"
                          className="p-2 rounded-lg text-text-tertiary hover:text-text-primary hover:bg-surface-hover transition-all"
                        >
                          <RotateCcw size={14} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={() => startEdit(cat)}
                          title="Editar"
                          aria-label={`Editar ${cat}`}
                          className="p-2 rounded-lg text-text-tertiary hover:text-accent hover:bg-accent/10 transition-all"
                        >
                          <Pencil size={14} />
                        </button>
                        <button
                          onClick={() => setDeleteTarget(cat)}
                          title={`Remover ${cat}`}
                          aria-label={`Remover ${cat}`}
                          className="p-2 rounded-lg text-text-tertiary hover:text-red-500 hover:bg-red-500/10 transition-all"
                        >
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </ManagerShell>

      <DeleteWithRedirectModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        subject={`a categoria "${deleteTarget ?? ''}"`}
        linkedLabel="lançamentos"
        linkedCount={linkedCount}
        targetLabel="categoria de destino"
        options={(visibleCategories.filter((c) => c !== deleteTarget).length > 0
          ? visibleCategories
          : categories
        ).filter((c) => c !== deleteTarget).map((c) => ({
          id: c,
          name: c,
          color: '#9ca3af',
        }))}
      />
      {iconPicker}
    </>
  )
}
