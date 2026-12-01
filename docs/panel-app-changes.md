# 패널 앱 변경 및 복구

기준 커밋은 `d23890f`입니다. [변경 패치](panel-app-changes.patch)는 이 기준에서 이번 작업으로 변경된 소스 전체를 담습니다.

| 항목 | 변경 내용 |
| --- | --- |
| 속도 설정 | 제목을 ‘속도 설정’으로 변경하고, 서버 설정값 또는 일시정지 직전 속도를 % 입력창에 표시합니다. ‘적용 속도’ 표시와 일반 상태 문구를 제거했습니다. 실행·재개 및 오류 표시는 기존 API 흐름을 따릅니다. |
| 프록시 | 상태 API만 `http://192.168.7.146:50051/api/proxy/robot-state-stream/status`를 호출합니다. SignalR 연결은 일반 서버 주소를 사용합니다. |
| 서버 주소 | 일반 API와 SignalR 기본값을 `192.168.7.146:3001`로 변경했습니다. 이전 기본 주소 `127.0.0.1:3001`은 처음 읽을 때 새 기본값으로 해석합니다. 업데이트 후 명시적으로 저장한 설정은 `server-address-v2` 키로 구분합니다. |
| 파라미터 조회 | 런타임 파라미터 화면에서 임시로 레시피 상세 API `GET /api/recipes/{recipeId}`를 사용합니다. `dynamicParams` 중 `runtimeEditable: true`인 항목을 표시하며, 제공된 레시피에서는 8개입니다. 모니터의 현장 신호 조회는 기존 런타임 API를 사용합니다. |
| 파라미터 편집 확인 | 저장된 값과 화면에서 편집한 값을 확인할 수 있습니다. `previewEdits`가 적용 버튼과 저장 호출을 모두 막습니다. 입력한 값은 앱 화면의 임시값입니다. |

## 소스 전체 되돌리기

저장소 루트에서 먼저 역적용 가능 여부를 확인하고, 통과한 경우에만 역적용합니다.

```sh
git apply --reverse --check docs/panel-app-changes.patch
git apply --reverse docs/panel-app-changes.patch
```

이후 같은 코드에 추가 수정이 생겨 검사가 실패하면 패치의 해당 부분을 현재 코드와 비교해 되돌립니다. 다시 적용할 때는 `git apply --check docs/panel-app-changes.patch`로 확인한 뒤 `git apply docs/panel-app-changes.patch`를 실행합니다.

## 임시 파라미터 동작만 되돌리기

- `panelSession.ts`의 화면 조회를 `api.runtimeParameters(recipeId, signal)`로 복구합니다. `App.tsx`에서 `previewEdits`를 제거하고, 레시피 실행 상태가 바뀌면 화면이 다시 조회하도록 패치의 기존 키 구성을 복구합니다.
- `ParameterPanel.tsx`에서 런타임 조회의 404 안내를 복구합니다. 일반 파라미터 전용 변환, 문구와 목 구현은 패치에서 해당 부분을 확인해 정리합니다.

소스 복구는 패널 PC의 저장된 서버 주소를 수정하지 않습니다. 패널에서 서버 주소를 별도로 다시 저장했다면 설정 화면에서 원하는 주소로 변경합니다.
