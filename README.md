# 함선 기원 — 비공식 팬 데모

## 프로젝트 구성

- [연출 리서치](research/GACHA-REVEAL-STUDY.md) — 5개 게임의 뽑기 컷 비교, 타임스탬프, 사운드 분석, 적용안.
- [콘셉트 아카이브](archive/README.md) — 배너 탐색부터 Fleet Dispatch까지. 영상 시안은 데모에 적용된 버전과 별개다.
- [초기 오프라인판](legacy/ship-wish.html)과 현재 웹 데모의 7개 원본 작업 커밋을 보존했다. 원본은 `design-rnd`의 `sites/ship-wish` (`b2209d3`)이며, 별도 저장소로 복제한 뒤 독립 실행 경로를 더했다. 기존 `/ship-wish/` 배포는 이 복제본으로 전환하지 않았다.

## Orbital Wish 실행

저장소의 [fleet-wish.html](fleet-wish.html)을 브라우저로 열면 된다. 로컬 서버를 쓰려면 저장소 루트에서 다음 명령을 실행하고 <http://127.0.0.1:8897/fleet-wish.html>을 연다. 호출권과 기록은 같은 브라우저와 주소에서 이어진다.

```sh
python3 -m http.server 8897 --bind 127.0.0.1 --protocol HTTP/1.1
```

한정 픽업이나 상시 호출을 고른 뒤 1회 또는 10회 호출을 누르고 봉인을 민다. 봉인을 당기면 이번 호출에서 가장 높은 등급이 판독기에 비친다. 4성은 보라색 접점 네 개, 5성은 금색 접점 다섯 개다. 클릭과 Enter로 봉인을 열 때도 같은 신호가 나온다. 장비와 차량도 받은 순서대로 공개되며, 마지막 카드는 결과표의 자기 자리로 들어간다. 5성에서는 네 접점이 켜진 뒤 수신기의 잠금 링을 잡는다. 시계 방향으로 돌려 홈에 맞추고 손을 놓으면 다섯 번째 접점이 붙는다. 도중에 놓으면 스프링이 링을 돌려보낸다. 키보드에서는 방향키로 돌리고 Enter로 체결할 수 있다. 관측창이 한 번에 열리며 그 틈에서 함선 영상의 첫 장면이 시작된다. 승무원이나 선체의 일부를 먼저 보여주고, 전경과 함명을 차례로 공개한다. 다음 보상으로 넘길 때까지 도크와 선체 주변의 움직임이 이어진다. 이드리스는 함급 이름 뒤에 P/M 형식과 픽업 여부가 따라온다. 한정 배너의 **5성 연출 체험**도 50:50으로 추첨한다. 일반 5성을 체험하면 같은 탭의 다음 체험은 그때 선택한 픽업이다. 실제 호출의 보장과 체험의 보장은 독립적이다.

- **리소스 다운로드**를 열면 이 기기에 저장할 가로·세로 영상, 음향, 함선 이미지의 남은 용량이 표시된다. 일시정지와 이어받기를 지원한다. 완료 후에는 같은 주소에서 오프라인 호출과 도감 재생이 가능하다. 브라우저 저장 기능은 HTTPS와 localhost에서 동작한다.
- **영상 스킵**은 현재 5성의 함명을 바로 공개한다. 한 번 더 넘기면 다음 미공개 5성의 잠금 링에서 멈춘다. 최신 11척의 편집을 차례대로 볼 수 있다. [챕터별 검토 영상](research/first-flight/19-director-cuts/fleet-premieres.mp4)
- **이드리스 한정 픽업**은 P와 M이 한 배너에서 나온다. 5성이 나오면 P 40%, M 10%, 일반 함선 50%다. 일반 5성 다음에 픽업이 보장되면 P 80%, M 20%다. 출시 광고 속 전투기가 이드리스의 그늘로 진입하는 장면을 두 모델이 공유한다. P는 구름 위 선체가 보일 때, M은 함수 레일건 발사와 표적 명중 뒤에 형식을 공개한다. [이전 판본의 공동 픽업 실플레이](research/first-flight/18-idris-pickup/idris-pickup.mp4)
  CIG는 초기에 M형의 판매 수량을 정해 두었다고 설명했다. 도감의 금액은 위키 매트릭스에 기록된 MSRP이고, 이 게임의 80:20은 공동 배너에 설정한 추첨 비율이다. [CIG의 Idris-M 수량 한정 설명](https://robertsspaceindustries.com/en/comm-link/transmission/13377-Anniversary-Sale-Details)
- **음량 설정**에서 전체 음량, 배경음, 효과음, 함선 영상의 원음을 각각 조절한다. 재생 중에도 바로 적용되며 같은 브라우저에 저장된다. [음원별 기준과 보정 방법](assets/draw/credits.md#게임-재생-음량)
- **상시 호출**에서 5성이 나오면 일반 함선 19척을 균등 추첨한다. 상시와 한정은 각각 90회 5성 천장과 10회 4성 이상 보장을 쌓는다. 한정의 픽업 확정은 한정 배너에 보관되고, 보유 함선·호출권·기록은 두 배너가 공유한다.
- **함선 도감**에서 성급과 개발 상태를 고르고 이름이나 제조사를 검색할 수 있다. **보유만**과 **5성**을 선택한 뒤 함선의 **연출 다시보기**를 누르면 해당 함선의 공개 영상이 재생된다. 도감으로 돌아오면 보던 목록과 위치가 유지된다.
- **테스트용 5성 상영관**은 주소 끝에 `#gallery`를 붙여 연다. 26척 중 한 척을 골라 즉시 재생한다. ‘공개 장면부터 재생’을 끄면 잠금 링부터 체험할 수 있다. 상영관 재생은 뽑기 기록이나 보장 횟수에 영향을 주지 않는다. [상영관 실제 플레이](research/first-flight/16-trailer-sound/reveal-room.mp4) · [함선별 영상·음향 출처](research/first-flight/17-signature-reveals/cuts.md)
- 호출권을 쓰면 10회 안에 4성 이상 함선 한 척을 보장한다. 1회 호출과 10연은 같은 횟수를 쌓고, 4성 또는 5성 함선을 얻으면 다시 센다. 10연의 지상차량 보장은 별도로 적용한다. 같은 종류의 배너에서는 픽업 변경과 새로고침 후에도 횟수가 이어지며 무료 체험은 횟수에 영향을 주지 않는다.
- 호출권 차감과 동시에 뽑기 결과를 브라우저에 저장한다. 스킵 버튼과 Esc는 다음 미공개 5성의 신호 수신 화면에서 멈춘다. 함선과 이름을 확인한 뒤 다시 스킵하면 다음 5성으로 이동한다. 남은 5성이 없으면 결과표가 열린다. 창을 다시 열어도 같은 보상과 공개 단계가 이어진다. 미리보기는 뽑기 기록에 남지 않는다.
- 공개 화면은 가로·세로 전용 영상과 판독기 프레임을 사용한다. 한정과 일반 5성 모두 관측창이 열리기 전까지 같은 판독기와 닫힌 문을 본다. 현재 5성 26척(일반 19척·한정 7척)은 각 함선의 공식 광고·공개 영상 또는 해당 기체와 도색의 공식 원화를 사용한다. 함명은 함선마다 다른 순간에 뜬다. 이드리스-M은 레일건을 발사하고 연기가 걷힌 뒤, 폴라리스는 어뢰 명중 뒤, 헐 E는 컨테이너가 화물 격자에 닿은 뒤에 공개한다. 페르세우스는 해머헤드를 들이받아 두 동강 내는 장면을 끝까지 보여주고, 잔해 사이로 빠져나간 뒤에 함명을 띄운다. [페르세우스 실제 플레이 영상](research/first-flight/16-trailer-sound/perseus-hammerhead.mp4) 공개 영상의 마지막 숏은 결과를 넘길 때까지 움직이는 대기 화면으로 이어진다. [26척의 공개 시각과 공식 원본](research/first-flight/17-signature-reveals/cuts.md) · [이전 편집의 네 함선](research/first-flight/17-signature-reveals/replays.mp4) 모션 감소 설정에서는 짧은 단계로 진행한다.
- [영상·음향 크레딧](assets/draw/credits.md)에 함선별 장면 출처, 원본 녹음, 음악과 이용 조건을 정리했다. [픽뚫에서 다음 픽업 확정까지](research/first-flight/14-five-star-arrival/off-banner-guarantee.mp4), [5성 잠금 링과 공개 영상](research/first-flight/14-five-star-arrival/five-star-arrival.mp4)과 [가챠 음향 조사·전후 비교](research/first-flight/14-five-star-arrival/sound-direction.md)에서 공개 순서와 소리를 확인할 수 있다.

### 빌드와 검증

```sh
python3 tools/build.py
python3 tests/build.test.py
node --test tests/rules.cjs tests/transactions.cjs
npm ci --ignore-scripts
npx playwright install chromium
node tests/browser.cjs http://127.0.0.1:8897/fleet-wish.html
node tests/cinema.cjs http://127.0.0.1:8897/fleet-wish.html
node tests/skip.cjs http://127.0.0.1:8897/fleet-wish.html
node tests/standard.cjs http://127.0.0.1:8897/fleet-wish.html
node tests/trailer-audio.cjs http://127.0.0.1:8897/fleet-wish.html
node tests/volume.cjs http://127.0.0.1:8897/fleet-wish.html
```

화면은 `src/index.html`, `src/app.js`와 같은 폴더의 스타일시트에서 수정한다. `src/rules.js`는 추첨, `src/storage.js`는 저장 데이터 복원, `src/draw.js`는 호출과 공개 단계, `src/fleet-index.js`는 도감·확률·기록을 담당한다. `src/draw-media.js`, `src/draw-gate.js`, `src/draw-coupler.js`, `src/draw-audio.js`가 재생 타이밍과 로컬 자산을 연결한다. `tools/build.py`는 화면, 스크립트, 데이터, 폰트를 `fleet-wish.html`로 묶는다. 실행 시에는 `assets/draw/`와 `studies/star-citizen/assets/display/`도 같은 상대 경로에 있어야 한다.

2026-11-27 [Star Citizen Wiki Ship Matrix](https://api.star-citizen.wiki/ship-matrix/vehicles) 공개 API 3개 페이지(100, 100, 67)에서 267개 ID를 대조했다. 플라이트 레디 238 / 컨셉 29는 매트릭스 표기이며, 실제 게임의 플레이 검증이나 구매 가능 여부를 뜻하지 않는다. 도감에는 지상차량과 장비도 포함된다. 비차량 장비(비컨) 두 건은 도감 전용. 도감은 RSI ID로 261종의 표시 이미지를 연결한다. 도색형 6종에는 각 에디션의 CIG 원화를 사용하고, 노틸러스 솔스티스는 흰색·금색 원화를 도감과 호출 영상에 함께 반영했다. 나머지 미등록 항목 6개는 도감에 표시한다. [RSI 팬 사이트 안내](https://support.robertsspaceindustries.com/hc/en-us/articles/360006895793-Star-Citizen-Fankit-and-Fandom-FAQ)에 따라 비공식 고지 및 이미지 출처 표식을 넣었다.

가격은 Wiki 매트릭스의 USD MSRP(세금·할인·재고·현행 결제 가격 아님). 3★는 $120 미만, 4★는 $120 이상 $600 미만, 5★는 $600 이상이다. MSRP가 없는 기체는 아래 한정 픽업 예외를 제외하고 미분류로 둔다. 개발 상태는 표시용이고 일반 함선·차량 풀과 90회 천장을 공유한다. [RSI IAE 2956 FAQ](https://robertsspaceindustries.com/spectrum/community/SC/forum/1/thread/iae-2956-faq-choose-your-adventure)의 수량 한정 6종에 군용 Idris-M을 더해 여섯 한정 배너에 일곱 함선을 편성했다. 한정 호출에서 5★가 나오면 50% 확률로 선택한 배너의 픽업을 지급한다. Kraken은 가격 미확인 상태를 유지하며 한정 픽업용 5★만 부여한다. 90회에는 5★가 확정된다. 일반 5★가 나오면 다음 5★는 선택한 한정 픽업이 확정되고, 픽업 획득 후 50/50으로 돌아간다. 이 50/50과 반천 상태는 한정 호출에 적용되며 픽업 변경과 새로고침에도 유지된다. 상시 호출의 5성은 일반 함선 19척 중 균등 추첨한다. 이미 결제한 호출은 저장된 보상과 당시 등급·픽업 판정으로 끝까지 공개한다. 기존 티켓·기록과 진행 횟수는 유지하며, 구버전의 두 천장은 높은 값을 이어받는다. 후원이나 실제 구매는 없다. `fleet-data.py --date YYYY-MM-DD PAGE1 PAGE2 PAGE3`로 보유 스냅샷을 갱신할 수 있다. 웹 요청 시 외부 가격 API를 읽지 않는다.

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
