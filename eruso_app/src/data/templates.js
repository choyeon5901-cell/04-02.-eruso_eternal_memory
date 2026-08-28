/**
 * src/data/templates.js
 * 추모공간 배경 템플릿 정의
 * — image: require() 번들 이미지
 * — color: 이미지 없을 때 배경색 fallback
 */

const TEMPLATES = [
  {
    id: "template_01",
    name: "전통 제상",
    desc: "한국 전통 제상과 창호지 배경",
    color: "#14213d",
    image: require("../../assets/templates/template_01.png"),
  },
  {
    id: "template_02",
    name: "달빛 정원",
    desc: "고요한 달빛 아래 정원",
    color: "#14091f",
    image: require("../../assets/templates/template_02.png"),
  },
  {
    id: "template_03",
    name: "숲속 휴식처",
    desc: "자연 속 평화로운 안식처",
    color: "#0f2319",
    image: require("../../assets/templates/template_03.png"),
  },
  {
    id: "template_04",
    name: "노을 언덕",
    desc: "따뜻한 노을빛 언덕",
    color: "#231410",
    image: require("../../assets/templates/template_04.png"),
  },
  {
    id: "template_05",
    name: "하늘 정원",
    desc: "구름 위 평온한 하늘 정원",
    color: "#191923",
    image: require("../../assets/templates/template_05.png"),
  },
];

export default TEMPLATES;
