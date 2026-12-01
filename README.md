# 함선 기원 (Ship Wish)

Star Citizen의 함선과 지상차량을 뽑는 비공식 팬 데모입니다. 상시 호출과 한정 픽업에서 1회·10회 뽑기를 할 수 있고, 5성 함선은 전용 영상으로 공개됩니다. 함선 도감에서 보유 함선을 확인하고 공개 연출을 다시 볼 수 있습니다. 실제 결제나 게임 연동은 없습니다.

## 로컬 실행

저장소 루트에서 Python 3.11 이상으로 서버를 켭니다.

```sh
python3 -m http.server 8897 --bind 127.0.0.1 --protocol HTTP/1.1
```

브라우저에서 [함선 기원](http://127.0.0.1:8897/fleet-wish.html)을 엽니다. 빌드된 HTML이 저장소에 포함되어 있습니다. 화면의 **리소스 다운로드**에서 이미지·영상·음향 저장을 마치면 같은 주소에서 오프라인으로 플레이할 수 있습니다.

## 빌드 및 테스트

소스나 데이터를 수정한 뒤 빌드와 기본 테스트를 실행합니다. Node.js는 20 이상을 사용합니다.

```sh
python3 tools/build.py
python3 tests/build.test.py
node --test tests/rules.cjs tests/transactions.cjs
```

브라우저 테스트는 로컬 서버를 켜 둔 상태에서 실행합니다.

```sh
npm ci --ignore-scripts
npx playwright install chromium
node tests/browser.cjs
node tests/cinema.cjs
```

## 참고 자료

- [영상·음향 크레딧](assets/draw/credits.md)
- [콘셉트 아카이브와 연출 조사](archive/README.md)
- [오프라인 초판](legacy/ship-wish.html)
