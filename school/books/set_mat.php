<?php
	include_once("../connections/connection.php");	
	
	$class = $_POST['class'];
	$session  = $_POST['session'];
	
	
	if($class =='')
	{
		header("Location: set_mat1.php"); exit;
	}
	
		// get level from class table
		$clsqu = mysql_query("SELECT levelid, deptid, class from schoolinfo.class WHERE cid = '$class'");
		$rwlcs = mysql_fetch_array($clsqu);
		$cls_level = $rwlcs['levelid'];
		$cls_dept = $rwlcs['deptid'];
		$cls_class = $rwlcs['class'];
		
	$listquery = mysql_query("select t1.mid, t1.clid, t2.material, quant, unprice, ttprice from schoolmt.cls_lev_book as t1
								left join schoolmt.materials as t2  on t2.mid = t1.mid
								where session = '$session' and deptid =  '$cls_dept'
								order by t2.type");
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Materials</title>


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
                                                    		  <td class="ui-corner-top" colspan="3" style="padding:1%;">ADD CLASSS MATERIALS</td> </tr>
                                                            <tr>
                                                              <td colspan="3" style="color:#09C; font-weight:bold;">School Materials for <?php
                                         	echo " ".$cls_class;
										  ?></td> </tr>                                                       
      <form name="frm" action="set_mat2.php" method="post">
      	  <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:18px">
        <td width="11%">No.</td> 
        <td width="20%">Code</td> 
        <td width="69%"> School Material
        <input type="hidden" name="class" value="<?php  echo $class;?>" />
         <input type="hidden" name="session" value="<?php  echo $session;?>" />
        
        
        </td>
        </tr>
	  <?php
	  	$num = 1;
	  	while($rowlist = mysql_fetch_array($listquery))
		{
			if($num%2 ==1)
			{	
	  ?>
      <tr style="background-color:#DDD">
        <td><?php  echo $num;?></td> 
        <td> <?php $mdd = $rowlist['mid'];
						echo $mdd; ?>
        	<input type="hidden" name="mid[]" value="<?php echo $mdd; ?>" />
            <input type="hidden" name="quant[]" value="<?php echo $rowlist['quant']; ?>" />
            <input type="hidden" name="unprice[]" value="<?php echo $rowlist['unprice']; ?>" />
            <input type="hidden" name="ttprice[]" value="<?php echo $rowlist['ttprice']; ?>" />
         </td> 
        <td>  <?php echo $rowlist['material']; ?></td>
        </tr>
         <?php
			}
			if($num%2 ==0)
			{	
	  ?>
      <tr style="background-color:#AAA">
        <td><?php  echo $num;?></td> 
        <td> <?php $mdd = $rowlist['mid'];
						echo $mdd;
					 ?>
        	<input type="hidden" name="mid[]" value="<?php echo $mdd; ?>" />
            <input type="hidden" name="quant[]" value="<?php echo $rowlist['quant']; ?>" />
            <input type="hidden" name="unprice[]" value="<?php echo $rowlist['unprice']; ?>" />
            <input type="hidden" name="ttprice[]" value="<?php echo $rowlist['ttprice']; ?>" />
         </td> 
        <td>  <?php echo $rowlist['material']; ?></td>
        </tr>
         <?php
			}
		 	$num ++;
		}
		 ?>
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                              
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