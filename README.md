# Logic Minimization Algorithm Architecture

본 프로그램은 메모리 폭발과 중복 탐색을 방지하기 위해 4단계(Phase) 파이프라인 구조로 설계되었습니다.

## 1. 전체 프로그램 아키텍처 (System Architecture)

* **Phase 1: 비트 연산 기반 주항(PI) 유도**
  * 입력된 Minterm과 Don't Care를 비트 마스크(value, mask)로 변환합니다.
  * 인접 그룹 간 비트 XOR 연산을 통해 차이가 1비트인 항들을 결합하여 모든 가능한 주항(Prime Implicant)을 도출합니다.

* **Phase 2: 주항 표(PI Chart) 한계 축소**
  * 추출된 PI들을 행(Row)으로, Minterm들을 열(Column)로 하는 2차원 논리 표를 구성합니다.
  * 필수 주항(EPI) 추출과 지배 규칙(Row/Column Dominance)을 반복 적용하여, 탐색 공간을 최소한의 '순환 코어(Cyclic Core)'로 압축합니다.

* **Phase 3: Algorithm X 기반 Minterm 타겟팅 DFS**
  * 축소된 순환 코어에 대해 분기 한정법(Branch and Bound)을 적용한 DFS 백트래킹을 수행합니다.
  * 행(PI) 중심의 순차 탐색이 가진 '순열 중복' 문제를 원천 차단하기 위해, '가장 제약이 심한 Minterm 열'을 고정 타겟으로 삼는 MRV(Minimum Remaining Values) 휴리스틱을 사용합니다.

* **Phase 4: 3단계 비용 필터링 및 포매팅**
  * 탐색된 유효 해들에 대해 하드웨어 구현 비용(Cost)을 계산합니다.
  * Product 수 → Literal 수 → Inverter 수의 3단계 정렬을 통해 전역 최적 해를 선별하고, 대수적 문자열(예: `x1x2'x3`)로 포매팅하여 출력합니다.

---

## 2. 핵심 데이터 구조 (Data Structures)

알고리즘의 단계별 수명 주기(Life Cycle)가 섞여 버그가 발생하는 것을 막기 위해, 데이터 구조를 역할에 따라 엄격히 분리했습니다.

**① CombinedTerm (1단계: PI 생성용)**
* `unsigned int value`: 항의 이진수 값 (리터럴 상태)
* `unsigned int mask`: Don't Care(`-`) 자리를 표시하는 비트 마스크
* `std::vector<int> minterms`: 병합되며 포함한 원본 최소항 목록
* `bool is_combined`: 다른 항과 결합했는지 여부. (1단계 종료 후 `false`인 항만 최종 PI로 선출)

**② PrimeImplicantRow (2~3단계: 주항 표 행 관리용)**
* `unsigned int value`, `mask`: (상동)
* `std::vector<int> covered_minterms`: 이 주항이 덮는 최소항 목록
* `bool is_deleted`: **[핵심 독립 플래그]** 표 축소 및 백트래킹 중 해당 행의 소거/배제 상태 관리

**③ MintermColumn (2~3단계: 주항 표 열 관리용)**
* `int minterm_value`: 최소항 번호 (Don't Care는 표에서 제외됨)
* `bool is_covered`: **[핵심 독립 플래그]** 현재 탐색 경로상에서 이 최소항이 주항에 덮였는지 관리

**④ SOPCandidate (4단계: 비용 평가용)**
* `std::vector<PrimeImplicantRow> pis`: 회로를 구성하는 주항 조합
* `int product_count`: 총 곱항(AND 게이트) 개수
* `int literal_count`: 총 리터럴(입력 핀) 개수
* `int inverter_count`: 총 인버터(NOT 게이트) 개수

---

## 3. 핵심 알고리즘 메커니즘 (Key Algorithms)

* **초고속 상태 병합 (Bitwise Merge):** 
  * 문자열 비교 대신 비트 연산 활용. `popcount(A.value ^ B.value) == 1`이고 `A.mask == B.mask`일 때 병합.
  * 병합 시 캐리(Carry) 오류를 막기 위해 덧셈(`+`) 연산 대신 순수 비트 연산(`A.mask | diff`, `A.value & ~new_mask`) 사용.

* **순환 코어 해결 (Exact Cover & Algorithm X):**
  * 단순 O/X 분기가 아닌, 아직 덮이지 않은 최소항 중 자신을 덮을 수 있는 PI가 가장 적은 열(Target Minterm)을 찾아 우선 분기.
  * 분기 후 재귀 호출 시, 이미 검사를 마친 PI 후보는 즉시 `is_deleted = true`로 마크하여 이후 형제 노드에서 중복 선택되는 논리적 오류를 완벽히 차단.

* **엄격한 약한 정렬 (Strict Weak Ordering):**
  * DFS 가지치기에서는 Product 개수가 하한선을 '초과(`>`)'할 때만 컷(Cut)하여 동률 최적 해를 보존.
  * `operator<` 오버로딩을 통해 최적 해들을 Literal과 Inverter 개수까지 3차원적으로 연쇄 정렬하여 궁극의 최소 면적 회로를 도출.

---

## 4. 내부 함수 설명서 (Internal Functions)

### [Phase 1: PI 유도]
* `group_by_onion_count()`: 입력값을 켜진 비트 수(popcount)에 따라 그룹화.
* `merge_terms_generation()`: 인접 그룹 간 비트 연산으로 병합 항 생성.
* `generate_all_PIs()`: 병합이 발생하지 않을 때까지 위 함수를 무한 반복하고 최종 `is_combined == false`인 PI 배열 반환.

### [Phase 2: 주항 표 축소]
* `reduce_pi_chart()`: 표 상태 변화가 없을 때까지(Steady-state) 아래 함수들을 반복 제어.
* `find_and_extract_EPIs()`: 해당 열을 덮는 PI가 1개뿐인 필수 주항을 찾아 확정 배열에 편입하고 관련 행/열 소거.
* `apply_row_dominance()`: 다른 행의 커버리지를 완벽히 포함(`A ⊇ B`)하는 상위 호환 행이 존재 시, 하위 호환 행 영구 소거.

### [Phase 3: 백트래킹 탐색]
* `solve_cyclic_core_target_dfs()`: Minterm 타겟팅 기반 분기 한정 알고리즘 수행.
  * **(가지치기)** 현재 비용이 최고 기록 초과 시 즉시 return.
  * **(기저 조건)** 모든 열 소거 완료 시 SOPCandidate 생성 후 후보군 벡터에 저장.
  * **(타겟 분기)** MRV 휴리스틱으로 타겟 열 선정 → 덮을 수 있는 PI 수집 → 백업 → 소거 마크 → 재귀 → 복구(Undo) → 탐색 완료된 PI 배제 마크.

### [Phase 4: 출력 포매팅]
* `calculate_costs()`: N개의 변수에 대해 `mask == 0`인 비트 수를 Literal로, 그중 `value == 0`인 비트 수를 Inverter로 산출.
* `convert_bit_to_string()`: 대수적 역변환. 비트 인덱스 `i`를 `x_{i+1}` (자릿수 + 1 규칙) 형태의 C++ `std::string`으로 변환. (Value 0이면 `x'`, 1이면 `x`)
* `print_final_optimized_sops()`: 정렬된 최적 해 중 공동 1위(비용 완전 동일)인 조합들을 모두 추출하여 최종 콘솔에 출력.
