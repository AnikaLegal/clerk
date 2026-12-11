from rest_framework.decorators import api_view

from case.utils.react import render_react_page

from .auth import coordinator_or_better_required


@api_view(["GET"])
@coordinator_or_better_required
def paralegal_list_page_view(request):
    return render_react_page(request, "Paralegals", "paralegal-list", {})
