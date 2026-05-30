# Logic Minimization Optimization Core

본 저장소는 Minterm/Don't Care 입력을 받아 최소 비용의 SOP(Sum of Products)를 찾는 논리식 최소화 프로그램의 내부 구조를 설명합니다.

핵심 목표는 두 가지입니다.

- **메모리 폭발 방지**: 모든 조합을 무작정 저장하거나 탐색하지 않고, 단계별로 문제 크기를 줄입니다.
- **중복 탐색 제거**: 같은 PI 조합이 순서만 바뀌어 반복 탐색되는 상황을 Algorithm X 방식으로 차단합니다.

배포용 시각 문서는 [index.html](./index.html)에 정리되어 있습니다.

---

## 1. 전체 프로그램 아키텍처

프로그램은 4단계 파이프라인으로 구성됩니다.

```mermaid
flowchart LR
    A["Input<br/>Minterms + Don't Cares"] --> B["Phase 1<br/>Bitwise PI Generation"]
    B --> C["Phase 2<br/>PI Chart Reduction"]
    C --> D["Phase 3<br/>Algorithm X Target DFS"]
    D --> E["Phase 4<br/>Cost Filter + Formatting"]
    E --> F["Optimized SOP<br/>x1x2' + x3..."]

    B -. "value / mask" .-> G["Prime Implicants"]
    C -. "EPI + Dominance" .-> H["Cyclic Core"]
    D -. "MRV + BnB" .-> I["Valid Covers"]
    E -. "Product -> Literal -> Inverter" .-> J["Global Optimum"]
```

### Phase 1: 비트 연산 기반 주항(PI) 유도

- 입력된 Minterm과 Don't Care를 `value`, `mask` 기반 비트 표현으로 변환합니다.
- 켜진 비트 수(popcount)에 따라 그룹화합니다.
- 인접 그룹끼리 XOR 연산을 수행하여 차이가 1비트인 항들을 병합합니다.
- 더 이상 병합되지 않은 항만 Prime Implicant로 선출합니다.

### Phase 2: 주항 표(PI Chart) 한계 축소

- PI를 행(Row), 실제 Minterm을 열(Column)로 하는 논리 표를 구성합니다.
- Don't Care는 PI 생성에는 사용되지만 최종 커버 대상 열에서는 제외됩니다.
- Essential Prime Implicant(EPI)를 먼저 확정합니다.
- Row/Column Dominance를 반복 적용하여 탐색해야 할 표를 최소한의 Cyclic Core로 압축합니다.

### Phase 3: Algorithm X 기반 Minterm 타겟팅 DFS

- 축소된 Cyclic Core에 대해 Branch and Bound DFS를 수행합니다.
- PI 행을 순서대로 고르는 방식 대신, 아직 덮이지 않은 Minterm 열 중 후보 PI가 가장 적은 열을 먼저 고릅니다.
- 이 MRV(Minimum Remaining Values) 휴리스틱으로 분기 수를 줄이고 순열 중복을 차단합니다.
- 재귀 중 이미 검사한 PI는 `is_deleted = true`로 마크하여 형제 노드에서 다시 선택되지 않도록 합니다.

### Phase 4: 3단계 비용 필터링 및 포매팅

- 탐색된 유효 해마다 하드웨어 구현 비용을 계산합니다.
- 정렬 우선순위는 `Product 수 -> Literal 수 -> Inverter 수`입니다.
- 동일 최적 비용을 가진 해가 여러 개라면 모두 보존하여 출력합니다.
- 최종 PI 조합은 `x1x2'x3` 같은 대수적 문자열로 변환됩니다.

---

## 2. 핵심 데이터 구조

단계별 수명 주기가 섞이면 표 축소와 DFS 백트래킹 상태가 충돌하기 쉽습니다. 그래서 데이터 구조를 역할별로 분리했습니다.

```mermaid
flowchart TB
    subgraph P1["Phase 1: PI 생성"]
        CT["CombinedTerm<br/>value, mask<br/>minterms<br/>is_combined"]
    end

    subgraph P23["Phase 2~3: 표 축소 + 탐색"]
        PIR["PrimeImplicantRow<br/>value, mask<br/>covered_minterms<br/>is_deleted"]
        MC["MintermColumn<br/>minterm_value<br/>is_covered"]
    end

    subgraph P4["Phase 4: 비용 평가"]
        SOP["SOPCandidate<br/>pis<br/>product_count<br/>literal_count<br/>inverter_count"]
    end

    CT --> PIR
    PIR --> SOP
    MC --> SOP
```

### CombinedTerm

1단계 PI 생성 전용 구조체입니다.

| Field | Role |
| --- | --- |
| `unsigned int value` | 항의 이진수 값, 즉 각 리터럴의 0/1 상태 |
| `unsigned int mask` | Don't Care 또는 병합으로 사라진 자리 표시 |
| `std::vector<int> minterms` | 병합 과정에서 포함하게 된 원본 최소항 목록 |
| `bool is_combined` | 다른 항과 결합되었는지 여부. 최종적으로 `false`인 항만 PI 후보가 됩니다. |

### PrimeImplicantRow

2~3단계에서 PI Chart의 행을 관리합니다.

| Field | Role |
| --- | --- |
| `unsigned int value, mask` | PI의 비트 표현 |
| `std::vector<int> covered_minterms` | 해당 PI가 덮을 수 있는 실제 Minterm 목록 |
| `bool is_deleted` | 표 축소와 DFS 중 행의 소거/배제 상태를 관리하는 독립 플래그 |

### MintermColumn

2~3단계에서 PI Chart의 열을 관리합니다.

| Field | Role |
| --- | --- |
| `int minterm_value` | 최소항 번호. Don't Care는 최종 표에서 제외됩니다. |
| `bool is_covered` | 현재 DFS 경로에서 이 Minterm이 이미 덮였는지 나타내는 독립 플래그 |

### SOPCandidate

4단계 비용 평가와 최종 정렬에 사용됩니다.

| Field | Role |
| --- | --- |
| `std::vector<PrimeImplicantRow> pis` | 회로를 구성하는 PI 조합 |
| `int product_count` | 총 곱항(AND 게이트) 개수 |
| `int literal_count` | 총 리터럴(입력 핀) 개수 |
| `int inverter_count` | 총 인버터(NOT 게이트) 개수 |

---

## 3. 핵심 알고리즘 메커니즘

### 초고속 상태 병합: Bitwise Merge

문자열 비교 대신 정수 비트 연산으로 병합 가능성을 판정합니다.

```cpp
diff = A.value ^ B.value;

if (A.mask == B.mask && popcount(diff) == 1) {
    new_mask = A.mask | diff;
    new_value = A.value & ~new_mask;
}
```

중요한 점은 병합 시 덧셈(`+`)을 사용하지 않는 것입니다. 덧셈은 carry가 발생할 수 있으므로, mask 갱신과 value 정리는 순수 비트 연산으로 처리합니다.

### 순환 코어 해결: Exact Cover & Algorithm X

축소 후 남은 Cyclic Core는 exact cover 문제로 볼 수 있습니다.

```mermaid
flowchart TD
    A["Uncovered Minterm Columns"] --> B["MRV<br/>candidate PI 수가 가장 적은 열 선택"]
    B --> C["Target Minterm 고정"]
    C --> D["Target을 덮는 PI들만 분기"]
    D --> E["선택한 PI가 덮는 열 mark covered"]
    E --> F["재귀 DFS"]
    F --> G["Undo로 상태 복구"]
    G --> H["검사 완료 PI는 is_deleted 처리"]
```

PI 행을 순서대로 선택하면 `{A, B}`와 `{B, A}` 같은 순열 중복이 생길 수 있습니다. 이 구현은 항상 특정 Minterm 열을 타겟으로 고정한 뒤 그 열을 덮는 PI만 분기하므로, 같은 조합을 다른 순서로 반복 탐색하는 문제를 구조적으로 줄입니다.

### 엄격한 약한 정렬: Strict Weak Ordering

최종 해는 다음 우선순위로 정렬합니다.

1. `product_count`: 곱항 수가 적을수록 우선
2. `literal_count`: 리터럴 수가 적을수록 우선
3. `inverter_count`: 인버터 수가 적을수록 우선

DFS 가지치기에서는 현재 product 수가 최고 기록을 **초과할 때만** 잘라냅니다. 동률 최적 해를 잃지 않기 위해 `>=`가 아니라 `>` 조건을 사용합니다.

---

## 4. 내부 함수 설명서

### Phase 1: PI 유도

| Function | Description |
| --- | --- |
| `group_by_onion_count()` | 입력값을 켜진 비트 수(popcount)에 따라 그룹화합니다. |
| `merge_terms_generation()` | 인접 그룹 간 비트 연산으로 병합 항을 생성합니다. |
| `generate_all_PIs()` | 병합이 더 이상 발생하지 않을 때까지 반복하고, `is_combined == false`인 항을 PI로 반환합니다. |

### Phase 2: 주항 표 축소

| Function | Description |
| --- | --- |
| `reduce_pi_chart()` | 표 상태 변화가 없을 때까지 EPI 추출과 지배 규칙을 반복합니다. |
| `find_and_extract_EPIs()` | 특정 열을 덮는 PI가 하나뿐이면 필수 주항으로 확정하고 관련 행/열을 소거합니다. |
| `apply_row_dominance()` | 다른 행의 커버리지를 완전히 포함하는 상위 호환 행이 있으면 하위 호환 행을 소거합니다. |

### Phase 3: 백트래킹 탐색

| Function | Description |
| --- | --- |
| `solve_cyclic_core_target_dfs()` | Minterm 타겟팅 기반 Branch and Bound DFS를 수행합니다. |

`solve_cyclic_core_target_dfs()`의 흐름은 다음과 같습니다.

1. 현재 비용이 최고 기록을 초과하면 즉시 반환합니다.
2. 모든 열이 덮이면 `SOPCandidate`를 생성해 후보군에 저장합니다.
3. MRV 휴리스틱으로 타겟 열을 고릅니다.
4. 타겟 열을 덮을 수 있는 PI를 수집합니다.
5. 상태를 백업하고 PI를 선택한 뒤 재귀 호출합니다.
6. 재귀가 끝나면 상태를 복구합니다.
7. 탐색 완료된 PI는 배제 마크하여 형제 노드 중복 선택을 방지합니다.

### Phase 4: 출력 포매팅

| Function | Description |
| --- | --- |
| `calculate_costs()` | `mask == 0`인 비트 수를 Literal로, 그중 `value == 0`인 비트 수를 Inverter로 계산합니다. |
| `convert_bit_to_string()` | 비트 인덱스 `i`를 `x{i+1}` 형태로 변환합니다. 값이 0이면 보수 표기(`x'`), 1이면 일반 표기(`x`)를 사용합니다. |
| `print_final_optimized_sops()` | 정렬된 후보 중 비용이 완전히 동일한 공동 1위 조합을 모두 출력합니다. |

---

## 5. 한 줄 요약

이 프로그램은 **비트 연산으로 PI를 빠르게 만들고, 표 축소로 탐색 공간을 줄인 뒤, MRV 기반 Algorithm X DFS로 중복 없는 exact cover를 찾고, 3단계 비용 기준으로 최종 SOP를 선별하는 구조**입니다.
