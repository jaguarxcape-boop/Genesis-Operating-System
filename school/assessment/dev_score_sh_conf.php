<?php
include_once("../connections/connection.php");	
	if (isset($_POST['sendstud']))
			{
					// get defined variables
					$ccsession = $_POST['session'];
					$ccclass = $_POST['class'];
					$ccode = $_POST['code'];
					$studid = $_POST['studid'];
					$stbj = $_POST['stbj'];
					$rmk = $_POST['rmk'];
					
					
					$count_sbj = count($stbj);
					
					//echo $count_studid; 
					//echo $studid[3];
					
					
					for ($i = 0; $i < $count_sbj; $i++)
					{
						//update students assessment.
					
					
						$insert_assess = "UPDATE schoolassess.progress
						set remark = '$rmk[$i]'
						WHERE studid ='$studid' and code = '$stbj[$i]' and session =$ccsession";
						
						mysql_query($insert_assess) or die(mysql_error());
						
					}
					
					
			}
	
	mysql_close($schoolcon);
		
		header("Location: dev_score_sh.php?session=$ccsession&class=$ccclass&code=$ccode")
	
	?>	