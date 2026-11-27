# 도킹 호출의 영상과 소리

## 함선과 판독기

함선 영상과 스타 시티즌 미술은 Cloud Imperium Games의 자료다. 로컬 팬 콘셉트에서 각 함선의 식별 동작을 78프레임으로 재편집했다. 함명·등급·슬롯 번호는 플레이어가 그린다. 각 영상의 첫·끝 WebP는 배포용 H.264에서 같은 프레임을 디코드한 이미지다. 이전 편집의 원본 시각, 역재생 여부, 샷 범위는 기체별 큐시트에서 확인할 수 있다. [원전·샷 목록](../../04-docking-sequence/cut-list.json)

| 보상 ID | 장면 | 원본 |
| --- | --- | --- |
| ship-28, ship-27 | 구름을 지나는 황색 Idris-P와 회색 Idris-M 함체 | [Behind the Ships · Aegis Idris-P](https://www.youtube.com/watch?v=idFmqkJzXe8) |
| ship-170 | 호위기를 지나 정면으로 들어오는 항모 | [Drake Interplanetary · Kraken 2948](https://www.youtube.com/watch?v=to1kDbR4L4I) |
| ship-175 | 시장 구획에서 크라켄 계열의 외부로 이어진다. 2019년 시장 원화에 깊이를 주고 호이스트를 추가한 뒤, 2018년 계열 외부 영상을 연결했다. | [Kraken Privateer](https://robertsspaceindustries.com/en/comm-link/transmission/16890-Kraken-Privateer) · [시장 원화](https://media.robertsspaceindustries.com/pvlo65ks7nfcp/source.jpg) · [Kraken 2948](https://www.youtube.com/watch?v=to1kDbR4L4I) |
| ship-55 | 곡면 선미에서 도시를 배경으로 한 전경으로 나가는 890 Jump | [Origin 890 Jump](https://www.youtube.com/watch?v=rvKS70FDZV8) |
| ship-149 | 지상 작업자의 시선에서 먼지를 일으키며 떠오르는 Pioneer. 2017년 공개 당시 디자인이다. | [Meet the Consolidated Outland Pioneer](https://www.youtube.com/watch?v=olxI7X7eac8) |
| ship-63 | 함대 사이에서 갈라진 선수가 보이는 재블린. Squadron 42의 UEES Gauntlet이 함급을 표현한다. | [Squadron 42 · CitizenCon 2954 gameplay](https://www.youtube.com/watch?v=1H-0x4xk2Xk&t=250s) |

판독기와 필름 이송은 Ship Wish에서 모델링한 장치다. 36프레임의 공통 입장에는 등급별 램프를 점등하지 않는다. [판독기 블렌더 원본](../../04-docking-sequence/optical-reader.blend)

## 장비

- 탐사 헬멧은 모델 지정이 없는 프로젝트 보상이다. Weehamster가 촬영한 RSI Pembroke 헬멧을 대표 이미지로 썼다. 배경을 분리해 색을 보정하고 검수함 속 얕은 입체면에 투영해 재조명했다. 원본과 변형 도판에 CC BY-SA 4.0이 적용된다. [원본 이미지와 저작자](https://starcitizen.tools/File:Pembroke_Helmet_-_In-game_SCT_logo.jpg) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- P4-AR 소총은 Teizan의 스크린샷을 배경 분리, 색 보정, 입체 투영·재조명 후 검수함에 합성했다. 원본과 변형 도판에 CC BY-SA 4.0이 적용된다. [원본 이미지와 저작자](https://starcitizen.tools/File:P4-AR_4.6.png) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- Coda 권총의 게임 미술은 Cloud Imperium Games 소유다. 보급품 이미지에 같은 검수함 촬영을 적용했다. [CIG Jump Point 원전](https://robertsspaceindustries.com/media/9xrwqguf1mo7dr/source/JP08-03-March-Prowler-To-The-People.pdf)

## 입력과 공개의 소리

접수 버튼, 필름 이송, 보통 칸의 체결, 5성 공개 악구와 명단 정착의 음향을 개별 48 kHz 스테레오 PCM 큐로 제작했다. 접수에서 필름이 다섯 번 걸리는 폴리, 일반 보상의 짧은 현·금속 접점, 5성의 첼로·하프·호른·현과 저음 충격은 이벤트 시점에 플레이어가 재생한다.

- Brian MacIntosh(BMacZero)의 물리 폴리를 발췌해 속도·필터·좌우 위치·반사음을 편집했다. [Mechanical Sounds](https://opengameart.org/content/mechanical-sounds) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/)
- rubberduck의 스위치·금속·목재 효과음을 발췌하고 재배치했다. [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/)
- Versilian Studios 및 VSCO 2 Community Edition 기여자의 실제 악기 샘플로 공개 악구를 편곡했다. [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/)
