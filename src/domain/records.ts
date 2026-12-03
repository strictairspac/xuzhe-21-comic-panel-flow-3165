import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {"key": "x", "label": "左上角横坐标", "type": "number", "unit": "px", "min": 0, "max": 5000, "step": 1},
  {"key": "y", "label": "左上角纵坐标", "type": "number", "unit": "px", "min": 0, "max": 5000, "step": 1},
  {"key": "width", "label": "分格宽度", "type": "number", "unit": "px", "min": 1, "max": 5000, "step": 1},
  {"key": "height", "label": "分格高度", "type": "number", "unit": "px", "min": 1, "max": 5000, "step": 1},
  {"key": "before", "label": "手动先于分格编号（填无可略）", "type": "text"},
]

export const seedRecords: Item[] = [
  {"id": "P12-A", "name": "雨檐远景", "group": "上排", "values": {"x": 34, "y": 32, "width": 350, "height": 225, "before": "无"}, "note": "跨页过渡之后的静态远景。"},
  {"id": "P12-B", "name": "随铃声入巷", "group": "上排", "values": {"x": 400, "y": 36, "width": 342, "height": 222, "before": "无"}, "note": "屋檐下出现第一句拟声。"},
  {"id": "P12-C", "name": "伞面滑落", "group": "中排", "values": {"x": 34, "y": 276, "width": 240, "height": 300, "before": "无"}, "note": "近景动作占左侧窄格。"},
  {"id": "P12-D", "name": "沿砖缝跟拍", "group": "中排", "values": {"x": 289, "y": 277, "width": 215, "height": 298, "before": "无"}, "note": "镜头视线移到砖缝水迹。"},
  {"id": "P12-E", "name": "借伞对话", "group": "中排", "values": {"x": 520, "y": 277, "width": 222, "height": 298, "before": "无"}, "note": "角色转身，接续下方全幅。"},
  {"id": "P12-F", "name": "巷口收束", "group": "下排", "values": {"x": 34, "y": 598, "width": 708, "height": 398, "before": "无"}, "note": "整幅收束，留右下角页码。"},
]
