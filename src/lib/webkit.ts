/** Safari の、ページを描くしくみ（WebKit）か。iPhone・iPad では、Chrome などのブラウザーも、これで描いている */
export const isWebKit = () => 'GestureEvent' in window || /\bAppleWebKit\b(?!.*Chrom)/.test(navigator.userAgent)
