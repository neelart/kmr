# Kamoraa Design & Implementation Spec

## 1. Design Tokens (Editorial Mobile)
- **Colors**: `surface` #FFFDFC, `surfaceSecondary` #F7F2F0, `brandPrimary` #E24B8F, `brandSecondary` #F5B36A (Gold), `textMain` #1C191A, `textMuted` #8A8184. Gradients: `['#FF7EB3','#8B5CF6','#FFA46B']`.
- **Typography**: Display: `Georgia` (Headers, Scores). Body: sans-serif.
  - Sizes: `xs`:12, `sm`:14, `base`:16, `lg`:20, `xl`:28, `2xl`:40, `3xl`:56.
- **Spacing**: `xs`:4, `sm`:8, `md`:12, `lg`:16, `xl`:24, `2xl`:32.
- **Radius**: `sm`:6, `md`:12, `lg`:20, `pill`:999.

## 2. Home Hero: Relationship Score & Day Counter
- **Layout**: Top margin `xl` below greeting. Unified large card with `expo-linear-gradient` (opacity 10% overlay) or pure `#FFFDFC` with shadow tier 1.
- **Relationship Score**: 
  - Value: 0-100 in `Georgia` `3xl` (`#1C191A`).
  - Label: "Thriving" / "Soulmates" in a pill (`surfaceSecondary` bg, `brandPrimary` text, `sm` size, `pill` radius).
  - Delta: "+5% this week" (`#34D399` text, `xs` size).
- **Day Counter**:
  - Text: "Day X together" (`Georgia` `xl`).
  - Milestone hint: "53 days to Day 365" (`textMuted` `sm`).
  - **Empty State**: Outline button "Set the day you met" -> opens date picker bottom sheet.
- **Interaction**: Tap hero -> opens `@gorhom/bottom-sheet` (snap 50%).
  - 5 horizontal bar indicators: Love tasks, Conversations, Time together, Memories, Growth.
  - Bars: `reanimated` `withSpring` fill on mount. Height `8px`, `brandPrimary` fill, `sm` text tip below each.

## 3. Task Kits (Premium Bundles)
- **Store Tab Banner**: Large card, gradient bg `['#FF7EB3','#8B5CF6','#FFA46B']` at 15% opacity. "Unlock Premium Kits" + Gold accent icon (`#F5B36A`).
- **/kits List**: 2-col grid or vertical list. Card radius `lg`. Lock icon (`Ionicons lock-closed`) over `expo-blur` overlay for unowned. Price (₹) in `Georgia` `lg`.
- **/kits/[slug] Detail**: Hero illustration/gradient. Big CTA: "Unlock Bundle - ₹X" sticky at bottom in `KeyboardAvoidingView`. Task list rows have `opacity: 0.5` + lock icon if locked.

## 4. Chat Screen Polish
- **Header**: Pulsing live dot next to partner's name. Use `reanimated` `withRepeat(withTiming(0.4, { duration: 1000 }), -1, true)` on opacity. Color: `#34D399`.
- **Day Separators**: `sm` pill in center of chat list (e.g., "Today"). `surfaceSecondary` bg, `textMuted` text.

## 5. Global Usability Polish (Home Screen)
1. **Hit Slops**: Add `hitSlop={{top:10, bottom:10, left:10, right:10}}` to all header icons/small buttons.
2. **Reduce Nav Clutter**: Hide bottom tabs when scrolling deep down feeds or inside chat.
3. **Skeleton Loading**: Replace generic spinners with skeleton boxes (`reanimated` fade) for home widgets.
4. **Sticky CTAs**: Ensure actionable bottom buttons stay anchored above the scroll content.
5. **Scroll Indicators**: `showsVerticalScrollIndicator={false}` on main scroll layers for a clean editorial look.
6. **Consistent Chevrons**: Add `Ionicons chevron-forward` (`textMuted`, size 16) to clickable widget headers ("Recent Tasks >").
7. **Empty States**: Ensure all widgets have a friendly empty state text ("No tasks yet!"), not blank space.
8. **Haptic Feedback**: Add haptics (impact/light) on pressing the Score card, navigating to Kits, or sending a chat message.