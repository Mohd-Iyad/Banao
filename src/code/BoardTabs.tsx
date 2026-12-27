import { board, boards, project, showBoard } from '../app/store'
import { partName } from '../editor/words'
import { PARTS } from '../parts'

/** Which board the code and the serial monitor below belong to. Only there with two boards. */
export const BoardTabs = () => <div class="code-boards" role="group" aria-label="The code of">
  {boards.value.map(id => <button type="button" key={id} aria-pressed={board.value === id} onClick={() => showBoard(id)}>{partName(project.value, PARTS, id)}</button>)}
</div>
