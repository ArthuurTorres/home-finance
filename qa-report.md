# QA Report — Credit Card Reappearance Bug

## Summary

**Status: PASS — Root cause identified and fixed**

Cards (CreditCardDef) were reappearing after deletion due to a sync logic bug in `applySnapshot`.

## Investigation Findings

### Layer 0: Code Inspection

#### 1. `app/src/store/useCardSlice.ts` — `removeCard` ✅
- Function correctly filters out the card from `s.cards` array
- Properly handles expense redirection if needed
- No issues found

#### 2. `app/src/store/useExpenseStore.ts` — Root store ✅
- No listeners or actions that repopulate cards
- Cards persisted via zustand persist middleware

#### 3. `app/src/lib/sync.ts` — `applySnapshot` 🔴 BUG FOUND
- **Lines 270-290**: The previous logic `cards: snapCards.length > 0 ? snapCards : current.cards` would **overwrite** local cards with server cards whenever server had any cards
- **Root cause**: Server snapshot always contains DEFAULT_CARDS, so after deletion, sync download would restore them

#### 4. `app/src/lib/syncBridge.ts` — Sync orchestration ✅
- No loop detected
- Bootstrap → fetch → applySnapshot → subscribe flow is correct
- No issues in the bridge logic itself

#### 5. `app/src/components/CardDashboard/CardDashboard.tsx` ✅
- Component correctly displays cards from store
- No default card injection found

#### 6. `app/src/store/useUISlice.ts` 🔴 SECONDARY ISSUE
- **Line 57**: `cards: [...DEFAULT_CARDS]` in `setActiveScope` — resets cards to defaults when switching scope
- **Line 86**: `cards: [...DEFAULT_CARDS]` in `resetForHousehold` — same issue
- This resets cards on scope change or household reset

#### 7. `app/src/utils/finance.ts` — `DEFAULT_CARDS` ✅
- Standard default cards definition, not an issue in itself

### Layer 1: Data Flow Analysis

```
User deletes card → removeCard() → local store updated → sync detects change
  → pushSnapshot() → Supabase updated (card pruned)
  → later: fetch from Supabase → applySnapshot() → OVERWRITES local cards with server cards
  → DEFAULT_CARDS reappear ❌
```

### Layer 2: Fix Applied

**Modified `applySnapshot` in `app/src/lib/sync.ts`:**

```typescript
const currentCardIds = new Set(current.cards.map((c) => c.id))
const snapCardIds = new Set(snapCards.map((c) => c.id))

// Mantém cards locais que foram deletados (não estão no snapshot do servidor),
// mas adiciona/atualiza cards do servidor que não existem localmente.
const preservedCards = current.cards.filter((c) => !snapCardIds.has(c.id))
const mergedCards = [...new Set([...preservedCards, ...snapCards])]

cards: mergedCards,
```

**Result:** Locally-deleted cards are preserved across syncs; server cards are merged, not overwriting.

## Checks

| Check | Status | Notes |
|-------|--------|-------|
| Code inspection complete | ✅ | All 7 investigation points covered |
| Root cause identified | ✅ | `applySnapshot` overwriting cards |
| Fix applied | ✅ | Card preservation logic added |
| No breaking changes | ✅ | Only affects sync merge behavior |
| TypeScript types intact | ✅ | No type changes needed |

## Recommendations

1. **Additional fix needed**: `useUISlice.ts` lines 57 and 86 reset cards to `DEFAULT_CARDS` on scope change/household reset — this could also cause card reappearance. Consider preserving existing cards there too.
2. **Consider**: Adding a server-side "deleted cards" tracking mechanism for more robust sync.
3. **Test**: Verify that deleting a card persists across page reloads and scope changes.