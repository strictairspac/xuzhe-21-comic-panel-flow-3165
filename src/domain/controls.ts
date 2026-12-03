import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {"key": "direction", "label": "阅读方向", "type": "select", "options": ["逐行从左读", "逐行从右读"]},
  {"key": "width", "label": "画布宽度", "type": "number", "unit": "px", "min": 1, "max": 5000, "step": 1},
  {"key": "height", "label": "画布高度", "type": "number", "unit": "px", "min": 1, "max": 5000, "step": 1},
  {"key": "gutter", "label": "最窄分格间距", "type": "number", "unit": "px", "min": 0, "max": 500, "step": 1},
]

export const scenarios: Scenario[] = [
  {"name": "左起发行样张", "description": "先复核常规左起版的开场和中排过渡。", "values": {"direction": "逐行从左读", "width": 780, "height": 1040, "gutter": 12}},
  {"name": "右起小册版", "description": "将每行横向优先级反转，仍保留从顶向下的行序。", "values": {"direction": "逐行从右读", "width": 780, "height": 1040, "gutter": 12}},
  {"name": "缩版裁口", "description": "保留原格位置，检查缩版变窄后哪些分格需要回改。", "values": {"direction": "逐行从左读", "width": 690, "height": 1040, "gutter": 22}},
]
