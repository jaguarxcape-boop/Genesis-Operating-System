<?php
	include_once("../connections/connection.php");	
	
	$subject = $_GET['code'];
	$class = $_GET['class'];
	$csession = $_GET['session'];
	
	$cosub = count($subject);
	
	
	
	if($class =='')
	{
		header("Location: ind_scoresheet1.php"); exit;
	}
	$listquery = mysql_query("SELECT studid, regno, concat(lname,  ' ', fname, ' ', IFNULL(mname,' '))as name 
							from schoolinfo.student_tb
							WHERE  completed =0 and  transfere =0 and class = '$class' and  dead = 0
							order by lname, fname");
							
		// get level from class table
		$clsqu = mysql_query("SELECT levelid, deptid, class from schoolinfo.class WHERE cid = '$class'");
		$rwlcs = mysql_fetch_array($clsqu);
		
		$cls_class = $rwlcs['class'];
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Assessment</title>


<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		 
                    
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
                                        
                                        		
   
        
                                                <td width="79%" class="main_content">
                                                	
                                                    
                                                    <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                                    		<tr class="me">
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">DEVELOPMENT PROGRESS SHEET - ADD PROGRESS SUBJECTS</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">
                                       Sudents in 
                                       <?php echo " ". $cls_class; ?>
                                       </td> </tr>                                                       
      <form name="frm" action="dev_score_sh2.php" method="post">
      	  <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:18px">
        <td width="11%">No.</td> 
        <td width="20%">  Registration No. </td> 
        <td width="69%"> Name of Pupil 
        	<input type="hidden" name="class" value="<?php echo $class; ?>" />
            
        </td>
        </tr>
        <?php
			if (mysql_num_rows($listquery) ==0)
			{
				echo "<div align=center style='color:red; font-size:18px'>";
				echo "There is no sudent in ". $cls_class; exit;
				echo "</div>";
			}
				for($i = 0; $i < $cosub; $i++)
				{
					
		?>
        	<input type="hidden" name="code[]" value="<?php  echo $subject[$i];?>" />
	  <?php
				}
	  	$num = 1;
		
	
	  	while($rowlist = mysql_fetch_array($listquery))
		{
			
			if($num%2 ==1)
			{
	  ?>
      <tr style="background-color:#DDD">
        <td><?php  echo $num;?></td> 
        <td> <?php echo $rowlist['regno']; 
			$is_student = $rowlist['studid'];
		?>
        	<!--<input type="hidden" name="studid[]" value="<?php echo $is_student; ?>" />-->
           
         </td> 
        <td>  <?php
			echo  "<a href='dev_score_sh2.php?studid=$is_student&class=$class&code=$subject&session=$csession'>";
			echo $rowlist['name'];
			echo "</a>";
			
			?></td>
        </tr>
         <?php
			}
			else
			if($num%2 ==0)
			{
	  ?>
      <tr style="background-color:#AAA">
        <td><?php  echo $num;?></td> 
        <td> <?php echo $rowlist['regno']; 
		$is_student = $rowlist['studid'];
		?>
        	<!--<input type="hidden" name="studid[]" value="<?php echo $rowlist['studid']; ?>" />-->
          
         </td> 
        <td>    <?php
			echo  "<a href='dev_score_sh2.php?studid=$is_student&class=$class&code=$subject&session=$csession'>";
			echo $rowlist['name'];
			echo "</a>";
			
			?></td>
        </tr>
         <?php
			}
		 	$num ++;
		}
		 ?>
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td></td> 
                                                              <td></td></tr>
       </form>                       
                                                    </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                    
        
        
        </div>
	<?php
	
	mysql_close($schoolcon);
	?>			
</body>
</html>