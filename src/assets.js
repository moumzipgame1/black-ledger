// 그림 연결표. 파일은 img/ 폴더에 같은 이름(.png .jpg .webp 중 하나)으로 넣으면 자리표시 대신 나온다.
"use strict";

const ASSET_INFO = {
  // 인물
  char_kangdohyeon: "강도현(나)", char_seomyeongcheol: "서명철 반장", char_yunharin: "윤하린",
  char_munjeongwoo: "문정우", char_choiyuna: "최유나", char_gotaesu: "고태수",
  char_jangmingu: "장민구", char_chajeonghun: "차정훈", char_parkchungil: "박춘길",
  char_namgunghyeon: "남궁현", char_kimsunja: "김순자", char_ryujigwang: "류지광",
  // 배경
  bg_interrogation: "취조실", bg_office: "강력계 사무실", bg_meeting: "강력계 회의실",
  bg_reservoir: "송현저수지 컨테이너", bg_home: "주인공의 집", bg_rooftop_greenhouse: "성수동 옥상 온실",
  bg_garage: "정비소", bg_visiting_room: "구치소 면회실", bg_pavilion: "평창동 산책로 정자",
  bg_capsule_hotel: "공항 앞 캡슐호텔", bg_motel_203: "여관 203호", bg_nursing_home: "요양원 숙직실",
  bg_study: "성북동 서재", bg_waste_yard: "의료 폐기물 야적장",
  bg_church_basement: "교회 지하 모임 공간", bg_bank: "은행 지점", bg_apartment_gate: "아파트 경비실", bg_mansion_garage: "차정훈 저택 차고",
  bg_shelter: "피해자 쉼터", bg_sauna: "사우나 탈의실", bg_market_shop: "시장 반찬 가게", bg_nursing_lobby: "요양원 로비",
  bg_convenience_patio: "편의점 앞 파라솔", bg_living_room: "아파트 거실", bg_police_entrance: "경찰서 현관",
  bg_car: "차 안", bg_lobby: "회사 로비", bg_shabby_office: "낡은 사무실",
  bg_street_night: "밤 거리", bg_hospital: "병원 1인실", bg_rooftop: "경찰서 옥상",
  // 이벤트 CG
  cg_title: "타이틀", cg_ledger_page: "찢긴 수첩 종이", cg_drawer_ledger: "서랍 속 검은 수첩",
  cg_ending_confession: "취조실 이쪽 의자", cg_ending_night: "화이트보드 앞 두 장의 사진",
};

// 말하는 사람 → 인물 그림
const SPEAKER_ART = {
  "나": "char_kangdohyeon", "서명철": "char_seomyeongcheol", "서명철(스피커)": "char_seomyeongcheol",
  "윤하린": "char_yunharin", "문정우": "char_munjeongwoo", "최유나": "char_choiyuna",
  "최유나(뉴스)": "char_choiyuna", "최유나(전화)": "char_choiyuna", "고태수": "char_gotaesu",
  "장민구": "char_jangmingu", "차정훈": "char_chajeonghun", "박춘길": "char_parkchungil",
  "남궁현": "char_namgunghyeon", "김순자": "char_kimsunja", "류지광": "char_ryujigwang",
};

// 장면 → 배경. 없는 곳(차 안, 회사 로비 등)은 어두운 판에 장소 이름만 보인다.
const SCENE_BG = {
  "D1-A2": "bg_church_basement", "D1-A3": "bg_bank", "D1-A4": "bg_apartment_gate", "D1-B4": "bg_mansion_garage", "D1-B4a": "bg_mansion_garage", "D1-B4b": "bg_mansion_garage",
  "D2-A2": "bg_shelter", "D2-A3": "bg_sauna", "D3-A2": "bg_market_shop", "D3-A4": "bg_nursing_lobby",
  "D3-B2": "bg_convenience_patio", "D3-B3": "bg_living_room", "D3-A07": "bg_police_entrance", "D3-B07": "bg_police_entrance",
  "P-01": "bg_interrogation", "P-01a": "bg_interrogation", "P-01b": "bg_interrogation", "P-01c": "bg_interrogation",
  "P-02": "bg_office", "P-02a": "bg_office", "P-02b": "bg_office", "P-02c": "bg_office",
  "P-03": "bg_home", "P-04": "bg_reservoir", "P-04a": "bg_reservoir", "P-04b": "bg_reservoir", "P-04c": "bg_reservoir",
  "P-05": "bg_reservoir", "P-05b": "bg_home", "P-06": "bg_office",
  "D1-01": "bg_meeting", "D2-01": "bg_meeting", "D3-01": "bg_meeting", "F-01": "bg_meeting", "F-A01": "bg_meeting", "F-B01": "bg_meeting",
  "D1-B3": "bg_garage", "D2-B2": "bg_visiting_room", "D2-B2a": "bg_visiting_room", "D2-B2b": "bg_visiting_room",
  "D3-A1": "bg_nursing_home", "D3-B4": "bg_waste_yard", "D3-B4a": "bg_waste_yard", "D3-B4b": "bg_waste_yard",
  "D1-A05": "bg_interrogation", "D1-A06": "bg_interrogation", "D1-A07": "bg_interrogation",
  "D1-B05": "bg_interrogation", "D1-B06": "bg_interrogation", "D1-B07": "bg_interrogation",
  "D2-A05": "bg_interrogation", "D2-A06": "bg_interrogation", "D2-B06": "bg_interrogation", "D2-B07": "bg_office",
  "D3-A05": "bg_nursing_home", "D3-A06": "bg_interrogation", "D3-B05": "bg_study", "D3-B06": "bg_interrogation",
  "D1-R1": "bg_office", "D1-R2": "bg_office", "D1-R3": "bg_rooftop_greenhouse", "D1-R4": "bg_capsule_hotel",
  "D2-R1": "bg_office", "D2-R2": "bg_office", "D2-R3": "bg_pavilion", "D2-R4": "bg_motel_203",
  "D3-R1": "bg_office", "D3-R2": "bg_office", "D3-R3": "bg_study", "D3-R4": "bg_nursing_home",
  "D1-A01": "bg_car", "D1-B01": "bg_car", "D2-A01": "bg_car", "D2-B01": "bg_car", "D3-A01": "bg_car", "D3-B01": "bg_car",
  "D2-B05": "bg_car", "D1-B1": "bg_lobby", "D2-B4": "bg_lobby", "D3-B1": "bg_lobby",
  "D1-A1": "bg_shabby_office", "D2-A1": "bg_shabby_office", "D2-B3": "bg_shabby_office", "D3-A3": "bg_shabby_office", "F-B02": "bg_shabby_office",
  "D2-A4": "bg_street_night", "D2-A07": "bg_street_night", "D2-B1": "bg_street_night",
  "D1-B2": "bg_hospital", "F-A02": "bg_rooftop",
  "F-B03": "bg_home", "E1": "bg_home", "E2": "bg_office", "E3": "bg_home",
};
