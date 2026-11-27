# 격납고 효과음

레버를 당기면 금속 걸쇠가 먼저 걸린다. 645ms 뒤 콕핏 스피커에서 Cloud Imperium Games의 **Objective received** 세 음이 들린다. CIG가 2014년 11월 개발 보고서에 올린 0.756초짜리 설계 예시를 원래 피치와 리듬으로 쓰고, 스피커 대역과 짧은 반사음을 입혔다. 이 사운드의 사용 범위는 이번 로컬 팬 시안이며, 공개 제품에 재사용할 권한은 별도 확인이 필요하다. [CIG 개발 보고서의 Audio 항목](https://robertsspaceindustries.com/en/comm-link/transmission/14345-Monthly-Report-November) · [공식 OGG](https://robertsspaceindustries.com/media/u5qs84jgph4q4r/source/DI_Objective_Recieved.ogg)

## 장면별 동작

| 파일 | 길이 | 타이밍과 소리 |
| --- | --- | --- |
| accept.wav | 1.46초 | 입력에 걸쇠가 반응하고 모터가 올라간 뒤 스피커가 접수를 확인한다. |
| advance.wav | 0.32초 | 다음 슬롯으로 넘어갈 때 레일이 옆으로 밀리고 끝에서 걸린다. |
| common.wav | 0.48초 | 일반 함선이 등록되는 순간 금속판이 한 번 울린다. |
| repeat.wav | 0.27초 | 중복 등록은 70ms 간격의 짧은 내림 두 음으로 구별한다. |
| four.wav | 1.02초 | 4성 슬롯 진입 후 105·180·255·330ms에 네 핀이 차례로 켜지고 616ms에 유리 공명이 열린다. |
| release.wav | 1.24초 | 5성 잠금이 해제되는 프레임에 금속 체결음이 난다. 92ms 뒤 공기압이 풀린다. |
| flyby.wav | 1.68초 | 함체가 전면에 나올 때 엔진이 왼쪽 가까이에서 오른쪽 멀리로 지나간다. |
| board.wav | 0.89초 | 결과판이 제자리에 들어갈 때 체결음 뒤로 두 번의 판독음이 남는다. |

## 재료

- 금속 걸쇠·래칫·레일에는 Brian MacIntosh(BMacZero)의 녹음을 발췌해 속도, 대역, 좌우 위치를 바꿨다. [Mechanical Sounds](https://opengameart.org/content/mechanical-sounds) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 스위치·문·압축 공기·유리·목재에는 rubberduck의 샘플을 편집해 썼다. 등급별 음정, 모터와 선체 공명, 공간 반사음은 이 시안을 위해 합성했다. [100 CC0 SFX #2](https://opengameart.org/content/100-cc0-sfx-2) · [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 함선 엔진에는 digifishmusic가 이륙 직후의 Saab 340A를 녹음한 **Propellor Plane Fly-By.wav**의 24.38초 지점부터 발췌했다. 재생 속도를 원본의 84%에서 42%로 내리고, 대역과 좌우 위치를 바꾼 뒤 모터·바람·실내 반사를 더했다. [원본 녹음](https://freesound.org/people/digifishmusic/sounds/54968/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## 뽑기 연출에서 가져온 타이밍

- **승리의 여신: 니케** 실플레이의 2.80초에는 문틈이 생기고 3.13초에는 금빛이 나타난다. 디코딩한 영상 전체 소리의 250ms 평균 레벨은 2.50초에 −14.6dBFS, 2.75초에 −9.6dBFS, 3.25초에 −8.8dBFS다. 색이 확정되기 전부터 커지고 확정 후에 한 번 더 올라간다. 함선에서는 잠금을 푸는 소리와 선체가 드러나는 엔진음을 독립 이벤트로 옮겼다. [실제 모집 영상](https://x.com/1131600682/status/1613818667564929024)
- **우마무스메** 실플레이에서 25초대에 게이트를 다시 보여주고, 26초대에 색이 바뀌고, 27초대에 실루엣이 튀어나온다. 영상 전체 소리의 250ms 평균 레벨도 25.75초 −14.0dBFS, 26.50초 −20.5dBFS, 26.75초 −11.3dBFS 순서로 떨어졌다가 다시 오른다. 함선 이름을 공개하기 전 효과음 사이에 여백을 두는 근거다. 두 영상은 화면과 믹스의 타이밍 비교에만 사용했다. [실제 육성 우마무스메 뽑기 영상](https://x.com/pontako67G/status/1366707502272839680)
