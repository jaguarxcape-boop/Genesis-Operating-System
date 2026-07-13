// JavaScript Document

$(document).ready(function(){
		
		$("#date").datepicker();
		
		$("#date1").datepicker();
		
		$("#frmform").validate({
			rules:{
				name : "required"
			}
		});
		
				   
		$("frmcreateuser").validate({
			
				rules:{
							name: "required",
							fname:{required:true},
							staffnumber:{required:true}
							
							
						}
			
			});		   
				   
		});