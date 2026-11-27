# 함선 기원 — 비공식 팬 데모

## 프로젝트 구성

- [연출 리서치](research/GACHA-REVEAL-STUDY.md) — 5개 게임의 뽑기 컷 비교, 타임스탬프, 사운드 분석, 적용안.
- [콘셉트 아카이브](archive/README.md) — 배너 탐색부터 Fleet Dispatch까지. 영상 시안은 데모에 적용된 버전과 별개다.
- [초기 오프라인판](legacy/ship-wish.html)과 현재 웹 데모의 7개 원본 작업 커밋을 보존했다. 원본은 `design-rnd`의 `sites/ship-wish` (`b2209d3`)이며, 별도 저장소로 복제한 뒤 독립 실행 경로를 더했다. 기존 `/ship-wish/` 배포는 이 복제본으로 전환하지 않았다.

## 웹판 / Fleet Index

```sh
npm ci --ignore-scripts
python3 tools/build.py
python3 -m http.server 8897 --bind 127.0.0.1
```

브라우저에서 <http://127.0.0.1:8897/fleet-wish.html>을 연다. 이미지 256장은 함께 보존한 표시본이며, 외부 요청 없이 로컬 서버에서 읽는다. 빌드 산출물은 직접 수정하지 않는다. 테스트는 `python3 tests/build.test.py`, `node --test tests/rules.cjs`, `npx playwright install chromium` 후 서버를 켠 상태에서 `node tests/browser.cjs`와 `node tests/cinema.cjs`.

- `src/`: `index.html`·`styles.css`·`app.js`가 화면과 연출을 담당한다. `rules.js`가 추첨과 상태 전이를, `storage.js`가 저장과 마이그레이션을 담당한다. 화면의 두 확률표는 규칙 모듈 값을 공유한다.
- `data/`, `assets/`: 함선 스냅샷, 픽업 ID, 커뮤니티 로고. 함선 이미지는 기존 `/studies/star-citizen/assets/display/`를 사용한다.
- `tools/`: 원본 데이터 가공과 공개판 빌드. `tests/`: `python3 tests/build.test.py`, `node --test tests/rules.cjs`, `node tests/browser.cjs URL` (Playwright 필요).
- `legacy/`: 오프라인 초판 소스와 산출물. 공개판 빌드의 입력이 아니다.

### Orbital Transfer 연출

엔드필드 후반부 레퍼런스의 근접→궤도 와이드 전환 및 명조의 정체 공개 전 암전을 도크 클램프→행성/갠트리→구조물 통과→함선 공개로 응용했다. `dock-scene.js`는 Three.js 실시간 도크·카메라·행성이고, `cinema.js`가 컷/스킵과 자체 합성 Web Audio 큐를 담당한다. 함선 공개는 기존 아트이며 공식 3D 모델이나 OST는 포함하지 않는다. `5★ 연출 체험`은 활성 픽업 연출만 재생하며 티켓이나 기록을 바꾸지 않는다. WebGL 미지원 또는 모션 감소 설정에서는 결과 직행. `node tests/cinema.cjs URL`로 Chromium 데스크톱 및 모바일 뷰포트, 실제 추첨/스킵과 미지원 경로를 검증한다.

2026-11-27 [Star Citizen Wiki Ship Matrix](https://api.star-citizen.wiki/ship-matrix/vehicles) 공개 API 3개 페이지(100, 100, 67)에서 267개 ID를 대조했다. 플라이트 레디 238 / 컨셉 29는 매트릭스 표기이며, 실제 게임의 플레이 검증이나 구매 가능 여부를 뜻하지 않는다. 도감에는 지상차량과 장비도 포함된다. 비차량 장비(비컨) 두 건은 도감 전용. 공개 승인된 연구용 표시 이미지 256개를 RSI ID 기준으로 재사용한다. 매핑되지 않은 11개는 다른 모델 이미지로 대체하지 않는다. [RSI 팬 사이트 안내](https://support.robertsspaceindustries.com/hc/en-us/articles/360006895793-Star-Citizen-Fankit-and-Fandom-FAQ)에 따라 비공식 고지 및 이미지 출처 표식을 넣었다.

가격은 Wiki 매트릭스의 USD MSRP(세금·할인·재고·현행 결제 가격 아님). 3★ <$100, 4★ $100–299, 5★ ≥$300, MSRP 누락 9건은 미분류. 개발 상태는 표시용이고 일반 함선·차량 풀과 90회 천장을 공유한다. [RSI IAE 2956 FAQ](https://robertsspaceindustries.com/spectrum/community/SC/forum/1/thread/iae-2956-faq-choose-your-adventure)의 수량 한정 6종을 일반 풀에서 빼고 5★ 결과의 50%에서 선택한 한정 함선을 지급한다. Kraken은 가격 미확인 상태를 유지하며 한정 픽업용 5★만 부여한다. 90회에는 5★가 확정된다. 일반 5★가 나오면 다음 5★는 선택한 한정 픽업이 확정되고, 픽업 획득 후 50/50으로 돌아간다. 반천 상태는 픽업 변경과 새로고침에도 유지된다. 기존 티켓·기록과 진행 횟수는 유지하며, 구버전의 두 천장은 높은 값을 이어받는다. 후원이나 실제 구매는 없다. `fleet-data.py --date YYYY-MM-DD PAGE1 PAGE2 PAGE3`로 보유 스냅샷을 갱신할 수 있다. 웹 요청 시 외부 가격 API를 읽지 않는다.

## 오프라인 초판

`legacy/ship-wish.html`을 브라우저에서 열면 오프라인에서 작동한다. 계정·결제·게임 연동 없음.

| 첨부 이미지 (850×464)에서 관찰 | 응용 | 렌더 검증 |
|---|---|---|
| 배너 오른쪽의 대각선 함선, 왼쪽 금색 보상 콜아웃 | 도킹 뷰 오른쪽 함선, 왼쪽에 기원 제목과 10연/90회 정보 | 첫 화면에 선체와 기원 버튼이 함께 보임 |
| 얇은 청색 패널과 작은 확률표, 하단에 1회·10회 버튼 | 청색 궤도 터미널, 금색 10연 버튼, 모바일에서도 조작 우선 | 좁은 화면에서 가로 스크롤 없이 추첨 가능 |
| 정지 이미지라 공개 연출은 미확인 | 원신 기원을 연상시키는 유성 → 등급 색 → 결과 카드로 독립 구현 | 스킵·모션 감소에서도 같은 결과를 표시 |

함선 아트는 제공받은 참고 이미지에서 UI를 제외하고 잘라낸 부분만 사용한다. 폰트는 저장소의 Noto Sans KR이며 OFL 라이선스를 HTML에 포함했다. `python3 build.py`로 배포용 HTML을 재생성한다.

검증: Chromium 데스크톱 1280×800 및 모바일 폭 390px, 1회/10회, 스킵, 모션 감소, 차량 보장, 90회 천장, 캐피털 분기, 기록과 새로고침, 무료 충전. `node verify.cjs` (Playwright와 Chromium 필요).

기본 확률은 슬롯마다 FPS 장비 85%, 지상차량 10%, 함선 5%. 함선 중 소형 60%, 중형 30%, 대형 9.9%, 캐피털 0.1%. 10연에서 차량이 하나도 나오지 않으면 함선이 아닌 슬롯 하나를 차량으로 교체하고, 불가능한 경우에는 차량을 보너스로 추가한다. 함선이 89회 연속 나오지 않으면 다음 회차는 함선 확정(픽업 함선 확정 아님). 이 규칙은 본 데모용이며 정식 게임 규칙이 아니다.
