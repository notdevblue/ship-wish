# 함선 기원 — 콘셉트 아카이브

시안과 현재 작동하는 웹 데모는 별개다. 아래 MP4는 사전 렌더이며 드래그/터미널 조작은 시뮬레이션이다.

- [01 배너 탐색 및 A 원본 아트 프리뷰](01-banner/) — A/B/C, 재검토, 원본 기반 HTML·효과 컷, 당시 웹 화면.
- [02 Orbital Transfer 콘티](02-orbital/) — 초기 4컷과 무음 애니매틱. 실제 Three.js 컷신 소스는 루트 `src/`에 있다.
- [03 Black Signal](03-black-signal/) — 신호·공간 링·등급과 정체 분리.
- [04 Carrier Lock / Quantum Lock](04-carrier-lock/) — 다이얼 조작과 퀀텀 링 결합.
- [05 Stanton Relay / Aegis Impact](05-stanton-relay/) — A/B/C 공개 비교 및 연구 반영 v2.
- [06 Fleet Dispatch](06-fleet-dispatch/) — 새 ASOP풍 인도 터미널, 격납고와 함선 공개.
- [게임 5종 비교 연구](../research/GACHA-REVEAL-STUDY.md) — 참고 영상은 링크와 타임스탬프로 남기고 원본 게임 녹화·OST와 조사 캐시는 재배포하지 않는다.

## 렌더링 원본

[`render/`](render/)에 확보한 렌더러·생성 배경·공용 폴리를 보존했다. 콘셉트 비디오 폴더의 MP4는 당시 납품본이고, 렌더러는 별도 복제 환경용 상대 경로를 적용했다. Python(Pillow, NumPy), FFmpeg, 스크립트에 명시된 Linux DejaVu/Liberation/URW 폰트가 필요하다. 초기 배너/애니매틱은 납품본과 확보된 템플릿을 보존했으며 전 단계 생성 도구는 포함하지 않는다.

```sh
python3 archive/render/wish-storyboard.py
python3 archive/render/black-signal-render.py
python3 archive/render/carrier-lock/render.py
python3 archive/render/carrier-lock/aperture.py
for v in A B C; do python3 archive/render/carrier-lock/frequency.py "$v"; done
python3 archive/render/carrier-lock/frequency.py
python3 archive/render/carrier-lock/impact-v2.py
python3 archive/render/carrier-lock/fleet-dispatch-render.py
```

함선 아트 및 Star Citizen 설정은 Cloud Imperium 권리자 소유이며 비공식 팬 작업이다. 함선 표시는 기존 연구의 공개 승인 표시본에 한하며 원본 파일은 포함하지 않는다. 배경 콘셉트에는 생성 시안이 포함된다. 기계 폴리: Brian MacIntosh(BMacZero), [Mechanical Sounds](https://opengameart.org/content/mechanical-sounds), CC0. 원작 게임 음악은 들어 있지 않다.
